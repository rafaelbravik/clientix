import { Api, TelegramClient, utils } from "teleproto";
import { StringSession } from "teleproto/sessions";
import { CustomFile } from "teleproto/client/uploads";
import { basename } from "node:path";

import { exigeSenhaDeDuasEtapas } from "./auth-errors";
import type { TelegramUserCredentials } from "./credentials";
import { env } from "@/lib/env";
import { assertUrlDeMidiaSegura } from "@/lib/messaging/media/url-de-midia-externa";
import type {
  TelegramUserCheckPasswordParams,
  TelegramUserFloodError,
  TelegramUserMediaResult,
  TelegramUserMe,
  TelegramUserMessageResult,
  TelegramUserSendCodeParams,
  TelegramUserSendCodeResult,
  TelegramUserSendMediaParams,
  TelegramUserSendMessageParams,
  TelegramUserSignInParams,
  TelegramUserSignInResult,
} from "./types";
import { extFromMime, MAX_MEDIA_BYTES } from "@/lib/messaging/media/types";

const CONNECTION_OPTIONS = {
  connectionRetries: 3,
  requestRetries: 2,
  reconnectRetries: 3,
  retryDelay: 1_000,
  timeout: 20,
  autoReconnect: false,
  sequentialUpdates: true,
} as const;

function createClient(apiId: number, apiHash: string, sessionString = ""): TelegramClient {
  return new TelegramClient(new StringSession(sessionString), apiId, apiHash, CONNECTION_OPTIONS);
}

function saveSession(client: TelegramClient): string {
  const session = client.session.save();
  if (typeof session !== "string" || session.length === 0) {
    throw new Error("telegram_session_unavailable");
  }
  return session;
}

export function createTelegramUserClient(creds: TelegramUserCredentials): TelegramClient {
  return createClient(creds.apiId, creds.apiHash, creds.sessionString);
}

async function withClient<T>(
  apiId: number,
  apiHash: string,
  sessionString: string,
  operation: (client: TelegramClient) => Promise<T>,
): Promise<T> {
  const client = createClient(apiId, apiHash, sessionString);
  try {
    await client.connect();
    return await operation(client);
  } finally {
    await client.disconnect().catch(() => undefined);
  }
}

function floodWaitSeconds(error: unknown): number | null {
  if (error && typeof error === "object" && "seconds" in error) {
    const seconds = Number(error.seconds);
    if (Number.isFinite(seconds) && seconds > 0) return seconds;
  }
  const message = error instanceof Error ? error.message : String(error);
  const match = message.match(/(?:FLOOD(?:_PREMIUM)?_WAIT_(\d+)|wait of (\d+) seconds)/i);
  const seconds = match?.[1] ?? match?.[2];
  return seconds ? Number(seconds) : null;
}

export function createFloodError(seconds: number): TelegramUserFloodError {
  const err = new Error(
    `O Telegram pediu uma pausa de ${seconds} segundos antes de novas mensagens.`,
  ) as TelegramUserFloodError;
  err.code = "FLOOD_WAIT";
  err.retryAfterSeconds = seconds;
  return err;
}

function throwIfFlood(error: unknown): never {
  const seconds = floodWaitSeconds(error);
  if (seconds !== null) throw createFloodError(seconds);
  throw error;
}

function toUser(user: Api.TypeUser | undefined, phoneFallback: string): TelegramUserMe {
  if (!user || user.className !== "User") throw new Error("telegram_user_unavailable");
  return {
    id: user.id.toString(),
    phone: user.phone ?? phoneFallback,
    firstName: user.firstName ?? "Telegram",
    lastName: user.lastName ?? null,
    username: user.username ?? null,
  };
}

function peerFromReference(reference: string): Api.InputPeerUser {
  const match = /^tgu:(\d+):(-?\d+)$/.exec(reference);
  if (!match?.[1] || !match[2]) throw new Error("telegram_user_peer_unavailable");
  const userId = utils.parseID(match[1]);
  const accessHash = utils.parseID(match[2]);
  if (!userId || !accessHash) throw new Error("telegram_user_peer_unavailable");
  return new Api.InputPeerUser({ userId, accessHash });
}

export interface TelegramUserOutboxReadState {
  peerId: string;
  maxId: number;
}

/** Consulta o limite de leitura da outra pessoa para DMs específicas. */
export async function telegramUserGetOutboxReadStates(
  client: TelegramClient,
  references: readonly string[],
): Promise<TelegramUserOutboxReadState[]> {
  if (references.length === 0) return [];

  const peers = references.map(
    (reference) => new Api.InputDialogPeer({ peer: peerFromReference(reference) }),
  );
  // O schema MTProto exige InputDialogPeer; o binding teleproto tipa este
  // parâmetro como EntityLike, embora essa classe não pertença a essa união.
  const result = await client.invoke(
    new Api.messages.GetPeerDialogs({ peers: peers as unknown as Api.TypeEntityLike[] }),
  );

  return result.dialogs.flatMap((dialog) => {
    if (dialog.className !== "Dialog" || dialog.peer.className !== "PeerUser") return [];
    const maxId = Number(dialog.readOutboxMaxId);
    if (!Number.isSafeInteger(maxId) || maxId < 0) return [];
    return [{ peerId: dialog.peer.userId.toString(), maxId }];
  });
}

function messageResult(message: Api.Message): TelegramUserMessageResult {
  return { messageId: String(message.id), date: message.date };
}

/** Só o Storage assinado desta instalação pode ser baixado pelo processo local. */
function isSignedClientixMedia(url: URL): boolean {
  try {
    const storage = new URL(env.NEXT_PUBLIC_SUPABASE_URL);
    return (
      url.origin === storage.origin &&
      url.pathname.startsWith("/storage/v1/object/sign/whatsapp-media/")
    );
  } catch {
    return false;
  }
}

async function downloadSignedClientixMedia(url: URL): Promise<Buffer> {
  await assertUrlDeMidiaSegura(url.toString());
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30_000);
  try {
    const response = await fetch(url, {
      cache: "no-store",
      redirect: "error",
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`telegram_media_download_failed:${response.status}`);

    const declaredSize = Number(response.headers.get("content-length"));
    if (Number.isFinite(declaredSize) && declaredSize > MAX_MEDIA_BYTES) {
      throw new Error("telegram_media_too_large");
    }
    if (!response.body) throw new Error("telegram_media_empty");

    const reader = response.body.getReader();
    const chunks: Buffer[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      size += value.byteLength;
      if (size > MAX_MEDIA_BYTES) {
        await reader.cancel().catch(() => undefined);
        throw new Error("telegram_media_too_large");
      }
      chunks.push(Buffer.from(value));
    }
    if (size === 0) throw new Error("telegram_media_empty");
    return Buffer.concat(chunks, size);
  } catch (error) {
    if (controller.signal.aborted) throw new Error("telegram_media_download_timeout");
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

function fileNameForTelegram(input: {
  url: URL;
  filename?: string | null;
  mime?: string | null;
}): string {
  const mime = input.mime?.split(";")[0]?.trim().toLowerCase() || "application/octet-stream";
  let name = input.filename?.trim() || "";
  if (!name) {
    try {
      name = decodeURIComponent(input.url.pathname.split("/").at(-1) ?? "");
    } catch {
      name = "";
    }
  }
  name = basename(name.replace(/\\/g, "/"))
    .replace(/[\u0000-\u001f:*?"<>|]/g, "_")
    .trim()
    .slice(0, 180);
  if (!name) name = `arquivo.${extFromMime(mime)}`;
  if (!name.includes(".") && extFromMime(mime) !== "bin") {
    name = `${name}.${extFromMime(mime)}`;
  }
  return name;
}

export async function telegramUserSendCode(
  params: TelegramUserSendCodeParams,
): Promise<TelegramUserSendCodeResult> {
  const client = createClient(params.apiId, params.apiHash);
  try {
    await client.connect();
    const sent = await client.sendCode(
      { apiId: params.apiId, apiHash: params.apiHash },
      params.phone,
    );
    return {
      phoneCodeHash: sent.phoneCodeHash,
      isCodeViaApp: sent.isCodeViaApp,
      ...(sent.emailRequired ? { emailRequired: true } : {}),
      sessionString: saveSession(client),
    };
  } catch (error) {
    throwIfFlood(error);
  } finally {
    await client.disconnect().catch(() => undefined);
  }
}

export async function telegramUserSignIn(
  params: TelegramUserSignInParams,
): Promise<TelegramUserSignInResult> {
  return withClient(params.apiId, params.apiHash, params.sessionString, async (client) => {
    try {
      await client.invoke(
        new Api.auth.SignIn({
          phoneNumber: params.phone,
          phoneCodeHash: params.phoneCodeHash,
          phoneCode: params.phoneCode,
        }),
      );
    } catch (error) {
      if (exigeSenhaDeDuasEtapas(error)) {
        return {
          success: false,
          passwordNeeded: true,
          sessionString: saveSession(client),
        };
      }
      throwIfFlood(error);
    }

    if (!(await client.checkAuthorization())) throw new Error("telegram_authorization_incomplete");
    return {
      success: true,
      sessionString: saveSession(client),
      user: toUser(await client.getMe(), params.phone),
    };
  });
}

export async function telegramUserCheckPassword(
  params: TelegramUserCheckPasswordParams,
): Promise<TelegramUserSignInResult> {
  if (!params.sessionString) throw new Error("telegram_session_required");
  return withClient(params.apiId, params.apiHash, params.sessionString, async (client) => {
    try {
      await client.signInWithPassword(
        { apiId: params.apiId, apiHash: params.apiHash },
        {
          password: async () => params.password,
          onError: (error) => {
            throw error;
          },
        },
      );
    } catch (error) {
      throwIfFlood(error);
    }

    if (!(await client.checkAuthorization())) throw new Error("telegram_authorization_incomplete");
    return {
      success: true,
      sessionString: saveSession(client),
      user: toUser(await client.getMe(), params.phone),
    };
  });
}

export async function telegramUserGetMe(creds: TelegramUserCredentials): Promise<TelegramUserMe> {
  return withClient(creds.apiId, creds.apiHash, creds.sessionString, async (client) => {
    if (!(await client.checkAuthorization())) throw new Error("telegram_session_expired");
    return toUser(await client.getMe(), creds.phone);
  });
}

export async function telegramUserSendMessage(
  creds: TelegramUserCredentials,
  params: TelegramUserSendMessageParams,
): Promise<TelegramUserMessageResult> {
  return withClient(creds.apiId, creds.apiHash, creds.sessionString, async (client) => {
    if (!(await client.checkAuthorization())) throw new Error("telegram_session_expired");
    try {
      const sent = await client.sendMessage(peerFromReference(params.to), {
        message: params.text,
      });
      if (!sent || sent.className !== "Message") throw new Error("telegram_send_ack_missing");
      return messageResult(sent);
    } catch (error) {
      throwIfFlood(error);
    }
  });
}

export async function telegramUserSendMedia(
  creds: TelegramUserCredentials,
  params: TelegramUserSendMediaParams,
): Promise<TelegramUserMessageResult> {
  return withClient(creds.apiId, creds.apiHash, creds.sessionString, async (client) => {
    if (!(await client.checkAuthorization())) throw new Error("telegram_session_expired");
    let mediaUrl: URL;
    try {
      mediaUrl = new URL(params.mediaUrl);
    } catch {
      throw new Error("telegram_media_url_invalid");
    }
    const signedClientixMedia = isSignedClientixMedia(mediaUrl);
    if (
      (mediaUrl.protocol !== "https:" && !(mediaUrl.protocol === "http:" && signedClientixMedia)) ||
      mediaUrl.username ||
      mediaUrl.password
    ) {
      throw new Error("telegram_media_url_invalid");
    }

    try {
      const mime = params.mime?.split(";")[0]?.trim().toLowerCase() || undefined;
      const bytes = signedClientixMedia ? await downloadSignedClientixMedia(mediaUrl) : null;
      const file = bytes
        ? new CustomFile(
            fileNameForTelegram({ url: mediaUrl, filename: params.filename, mime }),
            bytes.byteLength,
            "",
            bytes,
          )
        : mediaUrl.toString();
      const sent = await client.sendFile(peerFromReference(params.to), {
        file,
        ...(mime ? { mimeType: mime } : {}),
        caption: params.caption ?? undefined,
        forceDocument: params.mediaType === "document",
      });
      if (!sent || sent.className !== "Message") throw new Error("telegram_send_ack_missing");
      return messageResult(sent);
    } catch (error) {
      throwIfFlood(error);
    }
  });
}

export async function telegramUserFetchMedia(
  creds: TelegramUserCredentials,
  peerReference: string,
  messageId: string,
): Promise<TelegramUserMediaResult> {
  let peer: Api.InputPeerUser;
  try {
    peer = peerFromReference(peerReference);
  } catch {
    throw new Error("telegram_media_reference_invalid");
  }
  const numericMessageId = Number(messageId);
  if (!Number.isSafeInteger(numericMessageId) || numericMessageId <= 0) {
    throw new Error("telegram_media_reference_invalid");
  }

  return withClient(creds.apiId, creds.apiHash, creds.sessionString, async (client) => {
    if (!(await client.checkAuthorization())) throw new Error("telegram_session_expired");
    const messages = await client.getMessages(peer, { ids: numericMessageId });
    const message = messages[0];
    if (!message?.media) throw new Error("telegram_media_missing");
    const content = await client.downloadMedia(message);
    if (!Buffer.isBuffer(content) || content.length === 0) throw new Error("telegram_media_empty");
    if (content.length > MAX_MEDIA_BYTES) throw new Error("telegram_media_too_large");
    const document =
      message.media.className === "MessageMediaDocument" ? message.media.document : undefined;
    if (document?.className === "Document" && Number(document.size) > MAX_MEDIA_BYTES) {
      throw new Error("telegram_media_too_large");
    }
    const isPdf = content.subarray(0, 4).toString("ascii") === "%PDF";
    const mime = isPdf
      ? "application/pdf"
      : document?.className === "Document"
        ? document.mimeType || "application/octet-stream"
        : message.media.className === "MessageMediaPhoto"
          ? "image/jpeg"
          : "application/octet-stream";
    return { buffer: content, mime };
  });
}

function messageIdFromExternalId(externalId: string, recipient: string): number {
  if (!externalId.startsWith(`${recipient}:`)) {
    throw new Error("telegram_message_reference_invalid");
  }
  const messageId = Number(externalId.slice(recipient.length + 1));
  if (!Number.isSafeInteger(messageId) || messageId <= 0) {
    throw new Error("telegram_message_reference_invalid");
  }
  return messageId;
}

export async function telegramUserEditMessage(
  creds: TelegramUserCredentials,
  params: { to: string; externalId: string; text: string },
): Promise<void> {
  await withClient(creds.apiId, creds.apiHash, creds.sessionString, async (client) => {
    if (!(await client.checkAuthorization())) throw new Error("telegram_session_expired");
    const messageId = messageIdFromExternalId(params.externalId, params.to);
    await client.editMessage(peerFromReference(params.to), {
      message: messageId,
      text: params.text,
    });
  });
}

export async function telegramUserRevokeMessage(
  creds: TelegramUserCredentials,
  params: { to: string; externalId: string },
): Promise<void> {
  await withClient(creds.apiId, creds.apiHash, creds.sessionString, async (client) => {
    if (!(await client.checkAuthorization())) throw new Error("telegram_session_expired");
    const messageId = messageIdFromExternalId(params.externalId, params.to);
    await client.deleteMessages(peerFromReference(params.to), [messageId], { revoke: true });
  });
}

import { graphBaseUrl } from "../meta/graph-base";
import type {
  InstagramAccountInfo,
  InstagramSendMessagePayload,
  InstagramSendResponse,
} from "./types";

function endpoint(baseUrl: string | undefined, path: string): string {
  return `${(baseUrl ?? graphBaseUrl()).replace(/\/+$/, "")}/${path.replace(/^\/+/, "")}`;
}

export async function instagramSendMessage(
  token: string,
  accountId: string,
  recipientId: string,
  text: string,
  apiBaseUrl?: string,
): Promise<{ messageId: string }> {
  const url = endpoint(apiBaseUrl, `${encodeURIComponent(accountId)}/messages`);
  const payload: InstagramSendMessagePayload = {
    recipient: { id: recipientId },
    message: { text },
  };

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(25_000),
  });

  const json = (await res.json().catch(() => ({}))) as InstagramSendResponse;

  if (!res.ok || json.error || !json.message_id) {
    const msg = json.error?.message || `instagram_send_failed: ${res.status}`;
    throw new Error(msg);
  }

  return { messageId: json.message_id };
}

export async function instagramSendMedia(
  token: string,
  accountId: string,
  recipientId: string,
  type: "image" | "audio" | "video" | "file",
  mediaUrl: string,
  apiBaseUrl?: string,
): Promise<{ messageId: string }> {
  const url = endpoint(apiBaseUrl, `${encodeURIComponent(accountId)}/messages`);
  const payload: InstagramSendMessagePayload = {
    recipient: { id: recipientId },
    message: {
      attachment: {
        type,
        payload: { url: mediaUrl },
      },
    },
  };

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(30_000),
  });

  const json = (await res.json().catch(() => ({}))) as InstagramSendResponse;

  if (!res.ok || json.error || !json.message_id) {
    const msg = json.error?.message || `instagram_send_media_failed: ${res.status}`;
    throw new Error(msg);
  }

  return { messageId: json.message_id };
}

export async function instagramReplyComment(
  token: string,
  commentId: string,
  message: string,
  apiBaseUrl?: string,
): Promise<{ commentId: string }> {
  const url = endpoint(apiBaseUrl, `${encodeURIComponent(commentId)}/replies`);

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ message }),
    signal: AbortSignal.timeout(20_000),
  });

  const json = (await res.json().catch(() => ({}))) as { id?: string; error?: { message: string } };

  if (!res.ok || json.error || !json.id) {
    const msg = json.error?.message || `instagram_reply_comment_failed: ${res.status}`;
    throw new Error(msg);
  }

  return { commentId: json.id };
}

export async function instagramGetAccount(
  token: string,
  accountId: string,
  apiBaseUrl?: string,
): Promise<InstagramAccountInfo> {
  const instagramLogin = apiBaseUrl?.includes("graph.instagram.com") === true;
  const url = instagramLogin
    ? new URL(endpoint(apiBaseUrl, "me"))
    : new URL(endpoint(apiBaseUrl, `${encodeURIComponent(accountId)}`));
  url.search = new URLSearchParams({
    fields: instagramLogin ? "user_id,username" : "id,username,name,profile_picture_url",
  }).toString();

  const res = await fetch(url, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
    },
    signal: AbortSignal.timeout(15_000),
  });

  const json = (await res.json().catch(() => ({}))) as InstagramAccountInfo & {
    user_id?: string | number;
    error?: { message: string };
    data?: Array<InstagramAccountInfo & { user_id?: string | number }>;
  };

  const account = Array.isArray(json.data) ? json.data[0] : json;
  const id = String(account?.user_id ?? account?.id ?? "");
  if (!res.ok || json.error || !id || (instagramLogin && id !== accountId)) {
    throw new Error(json.error?.message || `instagram_get_account_failed: ${res.status}`);
  }

  return { ...account, id };
}

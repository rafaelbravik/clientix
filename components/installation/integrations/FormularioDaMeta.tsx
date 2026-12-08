"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import {
  rotacionarVerifyTokenDaMeta,
  updateMetaApp,
  updateInstagramBusinessLogin,
  type UpdateMetaAppResult,
} from "@/app/actions/settings/updateMetaApp";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useT } from "@/hooks/i18n/useT";
import {
  MENSAGEM_DA_RECUSA_DE_ESCRITA,
  ehRecusaDeEscrita,
} from "@/lib/auth/recusa-de-escrita-de-admin";
import { copyToClipboard } from "@/lib/clipboard";

interface Props {
  /**
   * SE existe chave gravada — nunca QUAL, nem cifrada. Mesma disciplina de
   * `temSegredoSalvo` em `/admin/google` e de `hasToken` no canal oficial.
   */
  readonly temSegredoSalvo: boolean;
  /** SE existe token gravado. O valor não tem leitura: sai só da action que o gera. */
  readonly temTokenSalvo: boolean;
  readonly tokenGeradoEm: string | null;
  readonly atualizadoEm: string | null;
  /** O par está no `.env` desta instalação (o piso de rollback). */
  readonly temNoAmbiente: boolean;
  readonly leituraFalhou: boolean;
  readonly instagramAppId?: string | null;
  readonly temInstagramSegredoSalvo?: boolean;
  readonly instagramWebhookUrl?: string | null;
  readonly instagramWebhookVerifyToken?: string | null;
  readonly instagramOAuthRedirectUri?: string | null;
  /** Renderiza como seção dentro do painel unificado de integrações. */
  readonly compacto?: boolean;
}

/** O piso do schema da action. Abaixo disso o Zod recusa e a tela culparia o dono. */
const TAMANHO_MINIMO_DA_CHAVE = 16;

export function FormularioDaMeta({
  temSegredoSalvo,
  temTokenSalvo,
  tokenGeradoEm,
  atualizadoEm,
  temNoAmbiente,
  leituraFalhou,
  instagramAppId = null,
  temInstagramSegredoSalvo = false,
  instagramWebhookUrl = null,
  instagramWebhookVerifyToken = null,
  instagramOAuthRedirectUri = null,
  compacto = false,
}: Props) {
  const t = useT();
  const router = useRouter();
  const [chave, setChave] = useState("");
  const [instagramAppIdInput, setInstagramAppIdInput] = useState(instagramAppId ?? "");
  const [instagramAppSecretInput, setInstagramAppSecretInput] = useState("");
  /**
   * O token recém-gerado vive SÓ aqui, na memória desta aba. Recarregar a página
   * o perde — e isso é o desenho, não um defeito: a tela diz para copiar agora e
   * oferece gerar outro.
   */
  const [tokenNovo, setTokenNovo] = useState<string | null>(null);
  const [confirmandoTroca, setConfirmandoTroca] = useState(false);
  const [ocupado, iniciar] = useTransition();

  const podeSalvar = chave.trim().length >= TAMANHO_MINIMO_DA_CHAVE;
  const podeSalvarInstagram = /^\d{5,32}$/.test(instagramAppIdInput.trim()) &&
    (instagramAppSecretInput.trim().length >= TAMANHO_MINIMO_DA_CHAVE || temInstagramSegredoSalvo);

  function motivoDaRecusa(r: Extract<UpdateMetaAppResult, { ok: false }>): string {
    if (ehRecusaDeEscrita(r.error)) return t(MENSAGEM_DA_RECUSA_DE_ESCRITA[r.error]);
    switch (r.error) {
      case "invalid_input":
        return t(
          "A chave parece incompleta. Copie de novo do painel da Meta — ela tem 32 caracteres.",
        );
      case "app_secret_obrigatorio":
        return t("Cadastre a chave secreta do aplicativo primeiro. Sem ela o token não vale.");
      case "nada_para_salvar":
        return t("Nada mudou. Digite uma chave nova para substituir a atual.");
      case "instagram_app_secret_obrigatorio":
        return t("Cadastre o Instagram App Secret do Business Login para habilitar a conexão.");
      case "leitura_do_app_falhou":
        return t(
          "Não consegui conferir o que já está gravado, então nada foi alterado. Tente de novo em instantes.",
        );
      default:
        // Cifra indisponível ou erro do banco: o texto da action diz qual, e
        // quem administra o servidor precisa dele para agir. Nada foi gravado.
        return `${t("Não deu para salvar, e nada foi gravado.")} ${t(r.error)}`;
    }
  }

  function aoGravar(r: UpdateMetaAppResult, sucesso: string) {
    if (!r.ok) {
      toast.error(motivoDaRecusa(r));
      return;
    }
    if (r.verifyToken) setTokenNovo(r.verifyToken);
    toast.success(sucesso);
    router.refresh();
  }

  function salvar() {
    iniciar(async () => {
      const r = await updateMetaApp({ app_secret: chave.trim() });
      if (r.ok) setChave("");
      aoGravar(r, t("Chave secreta salva."));
    });
  }

  function gerarToken() {
    setConfirmandoTroca(false);
    iniciar(async () => {
      aoGravar(await rotacionarVerifyTokenDaMeta(), t("Token de verificação gerado."));
    });
  }

  function salvarInstagram() {
    iniciar(async () => {
      const r = await updateInstagramBusinessLogin({
        instagram_app_id: instagramAppIdInput.trim(),
        ...(instagramAppSecretInput.trim() ? { instagram_app_secret: instagramAppSecretInput.trim() } : {}),
      });
      if (r.ok) {
        setInstagramAppSecretInput("");
        toast.success(t("Configuração do Login do Instagram salva."));
        router.refresh();
      } else if (r.error === "nada_para_salvar") {
        toast.info(t("O App ID já está configurado."));
      } else {
        toast.error(motivoDaRecusa(r));
      }
    });
  }

  async function copiar(valor: string) {
    if (await copyToClipboard(valor)) toast.success(t("Copiado."));
    else toast.error(t("Não deu para copiar. Selecione o texto e copie à mão."));
  }

  return (
    <div className={compacto ? "flex flex-col gap-4" : "mx-auto flex max-w-2xl flex-col gap-6 p-6"}>
      <header>
        {compacto ? (
          <h2 className="text-xl font-semibold tracking-tight">
            {t("API Oficial da Meta desta instalação")}
          </h2>
        ) : (
          <h1 className="text-2xl font-semibold tracking-tight">
            {t("API Oficial da Meta desta instalação")}
          </h1>
        )}
        <p className="mt-1 text-sm text-muted-foreground">
          {t(
            "É com estas duas informações que o sistema confere que cada mensagem recebida pelo número oficial veio mesmo da Meta. Elas valem para a instalação inteira — cada empresa conecta o próprio número depois, em Conexões.",
          )}
        </p>
      </header>

      {leituraFalhou ? (
        <p
          role="alert"
          className="rounded-md border border-warning/40 bg-warning-bg p-3 text-xs leading-4 text-text-muted"
        >
          {t(
            "Não deu para ler a configuração salva agora, então o que aparece abaixo pode não ser o que está valendo. Recarregue a página antes de trocar qualquer coisa.",
          )}
        </p>
      ) : null}

      <Card className="flex flex-col gap-4 p-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="meta-app-secret">{t("Chave secreta do aplicativo")}</Label>
          <Input
            id="meta-app-secret"
            data-testid="meta-app-secret"
            type="password"
            autoComplete="off"
            value={chave}
            onChange={(e) => setChave(e.target.value)}
            placeholder={
              temSegredoSalvo ? t("••••••••  (já cadastrada)") : t("32 letras e números")
            }
          />
          <p className="text-xs text-muted-foreground">
            {temSegredoSalvo
              ? t(
                  "Já existe uma chave cadastrada. Deixe em branco para mantê-la, ou digite uma nova para substituir.",
                )
              : t(
                  "Fica no painel da Meta, em Configurações do app › Básico. Ela é guardada cifrada e nunca volta a aparecer nesta tela.",
                )}
          </p>
        </div>

        {temNoAmbiente ? (
          <p
            data-testid="meta-tem-no-ambiente"
            className="rounded-md border border-border bg-muted/30 p-3 text-xs text-muted-foreground"
          >
            {t(
              "Esta instalação já tem a chave e o token no arquivo de configuração do servidor. O que você salvar aqui passa a valer no lugar deles — e, a partir daí, é o token desta tela que precisa estar colado no painel da Meta.",
            )}
          </p>
        ) : null}

        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-muted-foreground">
            {atualizadoEm
              ? `${t("Última alteração em")} ${atualizadoEm}.`
              : t("Nunca configurado por aqui.")}
          </span>
          <Button data-testid="meta-salvar" disabled={!podeSalvar || ocupado} onClick={salvar}>
            {ocupado ? t("Salvando…") : t("Salvar")}
          </Button>
        </div>
      </Card>

      <Card className="flex flex-col gap-4 p-4">
        <div className="space-y-1">
          <h2 className="font-medium">{t("Instagram Login para esta instalação")}</h2>
          <p className="text-sm text-muted-foreground">
            {t(
              "As credenciais do Instagram Business Login são do proprietário da instalação. Cada empresa autoriza a própria conta profissional em Conexões.",
            )}
          </p>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="instagram-app-id">{t("Instagram App ID")}</Label>
          <Input
            id="instagram-app-id"
            inputMode="numeric"
            autoComplete="off"
            value={instagramAppIdInput}
            onChange={(event) => setInstagramAppIdInput(event.target.value.replace(/\D/g, ""))}
            placeholder={t("Instagram App ID do Business Login")}
          />
          <p className="text-xs text-muted-foreground">
            {t("Copie o Instagram App ID exibido em Instagram API › Business Login no painel da Meta.")}
          </p>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="instagram-app-secret">{t("Instagram App Secret")}</Label>
          <Input
            id="instagram-app-secret"
            type="password"
            autoComplete="new-password"
            value={instagramAppSecretInput}
            onChange={(event) => setInstagramAppSecretInput(event.target.value)}
            placeholder={temInstagramSegredoSalvo ? t("••••••••  (já cadastrado)") : t("Chave secreta do Business Login")}
          />
          <p className="text-xs text-muted-foreground">
            {temInstagramSegredoSalvo
              ? t("O Instagram App Secret já está guardado cifrado. Deixe em branco para mantê-lo, ou digite outro para substituir.")
              : t("Use o App Secret do mesmo app exibido junto ao Instagram App ID. Ele é separado da chave Meta geral acima e fica cifrado.")}
          </p>
        </div>
        {instagramWebhookUrl ? (
          <div className="space-y-2 rounded-md border bg-muted/30 p-3">
            <div className="space-y-1">
              <Label>{t("Callback compartilhado do Instagram")}</Label>
              <div className="flex items-center gap-2">
                <Input readOnly value={instagramWebhookUrl} className="font-mono text-xs" />
                <Button variant="outline" onClick={() => void copiar(instagramWebhookUrl)}>
                  {t("Copiar")}
                </Button>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              {t(
                "Cadastre este endereço no painel do app da Meta em Instagram › Webhooks. Ele precisa ser público e HTTPS. Ative os campos de mensagens e comentários; o app precisa estar em modo Live e ter permissões aprovadas para contas externas.",
              )}
            </p>
            {instagramWebhookVerifyToken ? (
              <div className="space-y-1">
                <Label>{t("Token de verificação do Instagram")}</Label>
                <div className="flex items-center gap-2">
                  <Input readOnly value={instagramWebhookVerifyToken} className="font-mono text-xs" />
                  <Button variant="outline" onClick={() => void copiar(instagramWebhookVerifyToken)}>
                    {t("Copiar")}
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  {t("Use este valor no campo Token de verificação da Meta. Ele corresponde ao token aleatório no fim do endereço de callback; as entregas POST são validadas com o Instagram App Secret.")}
                </p>
              </div>
            ) : null}
          </div>
        ) : null}
        {instagramOAuthRedirectUri ? (
          <div className="space-y-2 rounded-md border bg-muted/30 p-3">
            <div className="space-y-1">
              <Label>{t("URL de retorno OAuth do Instagram")}</Label>
              <div className="flex items-center gap-2">
                <Input readOnly value={instagramOAuthRedirectUri} className="font-mono text-xs" />
                <Button variant="outline" onClick={() => void copiar(instagramOAuthRedirectUri)}>
                  {t("Copiar")}
                </Button>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
            {t("Adicione este endereço às URLs de redirecionamento permitidas em Instagram Business Login no painel Meta. Deve corresponder exatamente ao callback da instalação. Em produção, use o domínio público HTTPS; 127.0.0.1 não é acessível pela Meta.")}
            </p>
          </div>
        ) : null}
        <div className="flex justify-end">
          <Button disabled={!podeSalvarInstagram || ocupado} onClick={salvarInstagram}>
            {ocupado ? t("Salvando…") : t("Salvar configuração")}
          </Button>
        </div>
      </Card>

      <Card className="flex flex-col gap-4 p-4">
        <div className="flex flex-col gap-1">
          <h2 className="font-medium">{t("Token de verificação")}</h2>
          <p className="text-sm text-muted-foreground" data-testid="meta-token-estado">
            {temTokenSalvo && tokenGeradoEm
              ? `${t("Gerado em")} ${tokenGeradoEm}.`
              : temTokenSalvo
                ? t("Já existe um token gerado.")
                : t(
                    "Ainda não existe. Ele é criado pelo sistema na primeira vez que você salva a chave secreta — ninguém precisa inventar nada.",
                  )}
          </p>
        </div>

        {tokenNovo ? (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="meta-token-gerado">{t("Seu token de verificação")}</Label>
            <div className="flex items-center gap-2">
              <Input
                id="meta-token-gerado"
                data-testid="meta-token-gerado"
                readOnly
                value={tokenNovo}
                className="font-mono text-xs"
                onFocus={(e) => e.currentTarget.select()}
              />
              <Button
                variant="outline"
                data-testid="meta-copiar-token"
                onClick={() => void copiar(tokenNovo)}
              >
                {t("Copiar")}
              </Button>
            </div>
            <p className="rounded-md border border-warning/40 bg-warning-bg p-3 text-xs leading-4 text-text-muted">
              <strong className="font-semibold text-text">{t("Copie agora.")}</strong>{" "}
              {t(
                "Por segurança, ele não aparece de novo depois que você sair desta página. Se perder, é só gerar outro aqui.",
              )}
            </p>
          </div>
        ) : null}

        <p className="text-xs text-muted-foreground">
          {t(
            "No painel da Meta, em WhatsApp › Configuração › Webhook, este token vai no campo “Verificar token”. O outro campo, “URL de callback”, é de cada número: ele aparece em Conexões › API Oficial (Meta), depois que o número é conectado. Abra Conexões em outra aba, para não perder o token desta página.",
          )}{" "}
          {/*
            Outra aba de propósito: o token recém-gerado vive só nesta página, e
            a URL de callback só em Conexões. Na mesma aba a pessoa perde o token
            no caminho — e copiar a URL depois sobrescreve a área de transferência.
          */}
          <Link
            href="/app/connections?aba=oficial"
            target="_blank"
            rel="noopener noreferrer"
            data-testid="meta-abrir-conexoes"
            className="font-medium text-foreground underline underline-offset-2"
          >
            {t("Abrir Conexões em outra aba")}
          </Link>
        </p>

        {temSegredoSalvo ? (
          <div className="flex justify-end">
            <Button
              variant="outline"
              data-testid="meta-gerar-token"
              disabled={ocupado}
              // Sem token gravado não há o que derrubar: gera direto. Com token,
              // a troca invalida o que está colado na Meta e pede confirmação.
              onClick={() => (temTokenSalvo ? setConfirmandoTroca(true) : gerarToken())}
            >
              {temTokenSalvo ? t("Gerar novo token") : t("Gerar token")}
            </Button>
          </div>
        ) : null}
      </Card>

      <AlertDialog open={confirmandoTroca} onOpenChange={setConfirmandoTroca}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("Gerar um novo token de verificação?")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t(
                "O token atual deixa de valer na hora. As mensagens que já chegam continuam chegando, porque elas são conferidas pela chave secreta. O que muda: a Meta só consegue confirmar o endereço do webhook de novo depois que você colar o token novo no painel dela.",
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Cancelar")}</AlertDialogCancel>
            <AlertDialogAction data-testid="meta-confirmar-novo-token" onClick={gerarToken}>
              {t("Gerar novo token")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

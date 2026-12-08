"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { apiClient } from "@/lib/api/client";
import { useT } from "@/hooks/i18n/useT";
import { copyToClipboard } from "@/lib/clipboard";
import { InstagramLogo, TiktokLogo } from "@/lib/ui/icons";

type ChannelStatus = {
  connected: boolean;
  provider: string;
  oauth_configured?: boolean;
  username?: string;
  display_name?: string;
  account_id?: string;
  business_id?: string;
  webhook_subscribed?: boolean | null;
  token_expires_at?: string | null;
  status_reason?: string | null;
  webhook_url?: string;
  webhook_secret?: string;
};

export function CanalInstagramTikTokClient() {
  const t = useT();

  const [igConnecting, setIgConnecting] = useState(false);

  // TikTok states
  const [ttBusinessId, setTtBusinessId] = useState("");
  const [ttToken, setTtToken] = useState("");
  const [ttSecret, setTtSecret] = useState("");
  const [ttName, setTtName] = useState("");
  const [ttSaving, setTtSaving] = useState(false);

  const queryIg = useQuery({
    queryKey: ["channel-instagram"],
    queryFn: async () => (await apiClient.get<{ data: ChannelStatus }>("/api/v1/channels/instagram")).data,
  });

  const queryTt = useQuery({
    queryKey: ["channel-tiktok"],
    queryFn: async () => (await apiClient.get<{ data: ChannelStatus }>("/api/v1/channels/tiktok")).data,
  });

  const igData = queryIg.data;
  const ttData = queryTt.data;

  useEffect(() => {
    const url = new URL(window.location.href);
    const result = url.searchParams.get("instagram_oauth");
    if (!result) return;

    if (result === "connected") toast.success(t("Instagram conectado."));
    else if (result === "connected_webhook_pending") {
      toast.warning(t("Conta conectada; a inscrição do webhook ainda está pendente. O sistema tentará novamente."));
    } else if (result === "instagram_authorization_cancelled") toast.info(t("Autorização do Instagram cancelada."));
    else toast.error(t("Não foi possível conectar a conta do Instagram. Confira as configurações do app e tente novamente."));

    url.searchParams.delete("instagram_oauth");
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
  }, [t]);

  function conectarInstagram() {
    setIgConnecting(true);
    window.location.assign("/api/v1/channels/instagram/oauth/connect");
  }

  async function handleSalvarTikTok(e: React.FormEvent) {
    e.preventDefault();
    setTtSaving(true);
    try {
      await apiClient.post("/api/v1/channels/tiktok", {
        business_id: ttBusinessId.trim(),
        token: ttToken.trim(),
        webhook_secret: ttSecret.trim() || undefined,
        display_name: ttName.trim() || undefined,
      });
      toast.success(t("TikTok Direct conectado!"));
      setTtBusinessId("");
      setTtToken("");
      setTtSecret("");
      void queryTt.refetch();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : t("Falha ao conectar TikTok"));
    } finally {
      setTtSaving(false);
    }
  }

  return (
    <div className="grid gap-6 md:grid-cols-2 mt-6">
      {/* Card Instagram */}
      <Card className="p-6 space-y-4">
        <div className="flex items-center justify-between border-b pb-3">
          <div className="flex items-center gap-2">
            <InstagramLogo
              size={20}
              weight="fill"
              aria-hidden="true"
              className="text-[#c13584] dark:text-[#f472b6]"
            />
            <h3 className="font-semibold">{t("Instagram Direct")}</h3>
          </div>
          {igData?.connected ? (
            <Badge className="bg-emerald-500 text-white">{t("Conectado")}</Badge>
          ) : (
            <Badge variant="outline">Desconectado</Badge>
          )}
        </div>

        {igData?.connected ? (
          <div className="space-y-3 text-sm">
            <p><strong>Conta:</strong> @{igData.username || igData.account_id}</p>
            {igData.webhook_subscribed === false ? (
              <p className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-muted-foreground">
                {t("A conta conectou, mas a inscrição para receber mensagens ainda está pendente. O sistema tentará novamente automaticamente.")}
              </p>
            ) : null}
            {igData.status_reason === "instagram_token_refresh_failed" ? (
              <p className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-muted-foreground">
                {t("Não foi possível renovar o acesso do Instagram. Desconecte e conecte a conta novamente para continuar recebendo e enviando mensagens.")}
              </p>
            ) : null}
            {igData.token_expires_at ? (
              <p className="text-xs text-muted-foreground">
                {t("Renovação do acesso prevista para")} {new Date(igData.token_expires_at).toLocaleDateString()}.
              </p>
            ) : null}
            <Button
              variant="destructive"
              size="sm"
              onClick={async () => {
                if (confirm(t("Desconectar Instagram?"))) {
                  try {
                    await apiClient.delete("/api/v1/channels/instagram");
                    toast.success(t("Instagram desconectado."));
                    void queryIg.refetch();
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : t("Não foi possível desconectar o Instagram."));
                  }
                }
              }}
            >
              {t("Desconectar")}
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            {igData?.oauth_configured ? (
              <>
                <p className="text-sm text-muted-foreground">
                  {t("Conecte a conta profissional autorizando o aplicativo da instalação. Cada empresa mantém a própria conta e o próprio token.")}
                </p>
                <Button type="button" size="sm" disabled={igConnecting} onClick={conectarInstagram} className="w-full">
                  {igConnecting ? t("Abrindo Instagram…") : t("Conectar com Instagram")}
                </Button>
              </>
            ) : (
              <p className="rounded-md border bg-muted/40 p-3 text-sm text-muted-foreground">
                {t("O proprietário da instalação precisa configurar o Instagram App ID e a chave secreta em Integrações antes de conectar contas.")}
              </p>
            )}
            <Button type="button" variant="outline" size="sm" disabled={igConnecting} onClick={() => void queryIg.refetch()} className="w-full">
              {t("Atualizar status")}
            </Button>
          </div>
        )}
      </Card>

      {/* Card TikTok */}
      <Card className="p-6 space-y-4">
        <div className="flex items-center justify-between border-b pb-3">
          <div className="flex items-center gap-2">
            <TiktokLogo
              size={20}
              weight="fill"
              aria-hidden="true"
              className="text-foreground"
            />
            <h3 className="font-semibold">{t("TikTok Direct")}</h3>
          </div>
          {ttData?.connected ? (
            <Badge className="bg-emerald-500 text-white">Online</Badge>
          ) : (
            <Badge variant="outline">Desconectado</Badge>
          )}
        </div>

        {ttData?.connected ? (
          <div className="space-y-3 text-sm">
            <p><strong>Conta:</strong> @{ttData.username || ttData.business_id}</p>
            <div className="p-3 rounded-md bg-muted/60 border text-xs space-y-2 font-mono">
              <div>
                <span className="text-muted-foreground block text-[10px] uppercase font-sans font-semibold">Webhook Callback URL</span>
                <div className="flex items-center justify-between gap-2 mt-0.5">
                  <span className="break-all select-all">{ttData.webhook_url}</span>
                  {ttData.webhook_url && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 px-2 text-xs"
                      onClick={async () => {
                        await copyToClipboard(ttData.webhook_url || "");
                        toast.success(t("URL do Webhook copiada!"));
                      }}
                    >
                      Copiar
                    </Button>
                  )}
                </div>
              </div>
              {ttData.webhook_secret && (
                <div>
                  <span className="text-muted-foreground block text-[10px] uppercase font-sans font-semibold">Webhook Secret / Client Secret</span>
                  <div className="flex items-center justify-between gap-2 mt-0.5">
                    <span className="break-all select-all">{ttData.webhook_secret}</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 px-2 text-xs"
                      onClick={async () => {
                        await copyToClipboard(ttData.webhook_secret || "");
                        toast.success(t("Secret copiado!"));
                      }}
                    >
                      Copiar
                    </Button>
                  </div>
                </div>
              )}
            </div>
            <Button
              variant="destructive"
              size="sm"
              onClick={async () => {
                if (confirm(t("Desconectar TikTok?"))) {
                  await apiClient.delete("/api/v1/channels/tiktok");
                  void queryTt.refetch();
                }
              }}
            >
              {t("Desconectar")}
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSalvarTikTok} className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="tt-acc">{t("Business Account ID do TikTok")}</Label>
              <Input
                id="tt-acc"
                placeholder="7123456789..."
                value={ttBusinessId}
                onChange={(e) => setTtBusinessId(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="tt-token">{t("Access Token TikTok Business")}</Label>
              <Input
                id="tt-token"
                type="password"
                placeholder="act.example..."
                value={ttToken}
                onChange={(e) => setTtToken(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="tt-secret">{t("Webhook / App Secret (Opcional - gerado se omitido)")}</Label>
              <Input
                id="tt-secret"
                type="password"
                placeholder="Client Secret do app TikTok..."
                value={ttSecret}
                onChange={(e) => setTtSecret(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="tt-name">{t("Nome de exibição")}</Label>
              <Input
                id="tt-name"
                placeholder="TikTok Oficial"
                value={ttName}
                onChange={(e) => setTtName(e.target.value)}
              />
            </div>
            <Button type="submit" size="sm" disabled={ttSaving} className="w-full">
              {ttSaving ? t("Conectando…") : t("Conectar TikTok")}
            </Button>
          </form>
        )}
      </Card>
    </div>
  );
}

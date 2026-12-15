"use client";
import { useRouter, useSearchParams } from "next/navigation";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ShareNetwork } from "@/lib/ui/icons";

import { RedesSociaisClient } from "./RedesSociaisClient";
import { CanalTelegramClient } from "./CanalTelegramClient";
import { CanalEmailClient } from "./CanalEmailClient";
import { CanalWidgetClient } from "./CanalWidgetClient";
import { CanalGraphParceiroClient } from "./CanalGraphParceiroClient";
import { CanalOficialClient } from "./CanalOficialClient";
import { CanalParceiroClient } from "./CanalParceiroClient";
import { CanalVozClient } from "./CanalVozClient";
import { ConnectionsClient } from "./ConnectionsClient";
import { TemplatesClient } from "./TemplatesClient";
import { TemplatesParceiroClient } from "./TemplatesParceiroClient";
import { TelefoniaClient } from "./TelefoniaClient";
import { useT } from "@/hooks/i18n/useT";
import { rotaDeTemplates } from "@/lib/channels/templates-fonte";
import { ABA_DO_PARCEIRO } from "@/lib/channels/navegacao-parceiro";

/**
 * Conexões — TODOS os canais em um lugar só.
 *
 * ─── Por que isto existe ────────────────────────────────────────────────────
 * Conectar o número por QR ficava aqui; conectar o número OFICIAL ficava em
 * Configurações; os templates, que só existem por causa do canal oficial, ficavam
 * numa terceira tela. Três lugares para uma coisa só — e o usuário precisava saber
 * de antemão que a resposta para "conectar meu WhatsApp" dependia de QUAL WhatsApp.
 *
 * A pergunta que a tela responde é "por onde meu negócio fala com o cliente". A
 * resposta é uma lista de canais, não um mapa do nosso código: quem instala não
 * sabe (nem deve saber) que um passa por QR e o outro por credencial da Meta.
 *
 * Templates entram como sub-aba do canal oficial, e não como item de topo, porque
 * eles NÃO existem fora dele: num canal por QR não há template a aprovar. Promovê-los
 * a item de primeiro nível sugeriria uma escolha que não existe.
 *
 * ─── A aba vive na URL ──────────────────────────────────────────────────────
 * `?aba=` e `?sub=` em vez de estado só em memória: as rotas antigas
 * (`/app/settings/canal-oficial`, `/app/settings/templates`) redirecionam para cá
 * apontando a aba certa, e um link colado no chat abre onde deveria. Aba que só
 * existe em `useState` transforma todo link salvo em "abre e procura de novo".
 */
export function ConexoesShell({
  wahaConfigured,
  wacallsConfigured,
  graphParceiro = null,
  partnerLabel,
}: {
  wahaConfigured: boolean;
  wacallsConfigured: boolean;
  partnerLabel: string;
  /**
   * O canal parceiro que espelha a Cloud API (recorte do #1130) é OPCIONAL DA
   * INSTALAÇÃO e nasce desligado (decisão do dono, doc 54). `null` = a
   * instalação não o liga, e a aba nem é montada — nem por `?aba=` na URL.
   * O rótulo vem do servidor porque a tela não pode nomear provider.
   */
  graphParceiro?: { label: string } | null;
}) {
  const t = useT();
  const router = useRouter();
  const params = useSearchParams();
  const abaParam = params.get("aba");
  const secaoParceiroParam = params.get("secao");
  const secaoParceiro =
    abaParam === "sociais" || secaoParceiroParam === "sociais" ? "sociais" : "whatsapp";
  const usaSub = abaParam !== "sociais" && secaoParceiro !== "sociais";
  const aba =
    abaParam === "sociais" || abaParam === "parceiro" || abaParam === ABA_DO_PARCEIRO
      ? ABA_DO_PARCEIRO
      : abaParam === "oficial"
        ? "oficial"
        : abaParam === "telefonia"
          ? "telefonia"
          : abaParam === "voz"
            ? "voz"
            : abaParam === "telegram"
              ? "telegram"
              : abaParam === "email"
                ? "email"
                : abaParam === "widget"
                  ? "widget"
                  : abaParam === "graph" && graphParceiro
                    ? "graph"
                    : "numeros";
  const sub = usaSub && params.get("sub") === "templates" ? "templates" : "conexao";

  const irPara = (
    proximaAba: string,
    proximaSub?: string,
    proximaSecaoParceiro?: "whatsapp" | "sociais",
  ): void => {
    const q = new URLSearchParams();
    const abaFinal =
      proximaAba === "sociais" || proximaAba === "parceiro" ? ABA_DO_PARCEIRO : proximaAba;
    const secaoFinal =
      proximaAba === "sociais"
        ? "sociais"
        : proximaAba === "parceiro"
          ? "whatsapp"
          : abaFinal === ABA_DO_PARCEIRO
            ? (proximaSecaoParceiro ?? "whatsapp")
            : null;
    if (abaFinal !== "numeros") q.set("aba", abaFinal);
    if (abaFinal === ABA_DO_PARCEIRO && secaoFinal === "sociais") q.set("secao", "sociais");
    if (
      proximaSub === "templates" &&
      !(abaFinal === ABA_DO_PARCEIRO && secaoFinal === "sociais")
    ) {
      q.set("sub", "templates");
    }
    const qs = q.toString();
    // Trocar de aba não é navegar para outra página; preserve a posição de rolagem.
    router.replace(qs ? "/app/connections?" + qs : "/app/connections", { scroll: false });
  };

  return (
    <Tabs value={aba} onValueChange={(v) => irPara(v)} className="flex flex-col gap-4">
      <TabsList className="h-auto max-w-full flex-wrap justify-start">
        <TabsTrigger value="numeros">{t("Números por QR")}</TabsTrigger>
        <TabsTrigger value="oficial">{t("API Oficial (Meta)")}</TabsTrigger>
        <TabsTrigger value="telegram">{t("Telegram")}</TabsTrigger>
        <TabsTrigger value="email">{t("E-mail")}</TabsTrigger>
        <TabsTrigger value="widget">{t("Chat do Site")}</TabsTrigger>
        <TabsTrigger value={ABA_DO_PARCEIRO}>{partnerLabel}</TabsTrigger>
        <TabsTrigger value="telefonia">{t("Telefone")}</TabsTrigger>
        <TabsTrigger value="voz">{t("Chamada de voz")}</TabsTrigger>
        {graphParceiro && <TabsTrigger value="graph">{graphParceiro.label}</TabsTrigger>}
      </TabsList>

      <TabsContent value="numeros" className="mt-0">
        <ConnectionsClient wahaConfigured={wahaConfigured} />
      </TabsContent>

      <TabsContent value="telegram" className="mt-0">
        <CanalTelegramClient />
      </TabsContent>

      <TabsContent value="email" className="mt-0">
        <CanalEmailClient />
      </TabsContent>

      <TabsContent value="widget" className="mt-0">
        <CanalWidgetClient />
      </TabsContent>

      <TabsContent value="telefonia" className="mt-0">
        <TelefoniaClient />
      </TabsContent>

      <TabsContent value="voz" className="mt-0">
        <CanalVozClient wacallsConfigured={wacallsConfigured} />
      </TabsContent>

      {graphParceiro && (
        <TabsContent value="graph" className="mt-0">
          {/* Sub-abas como nas demais: conectar e gerenciar modelos são tarefas
              diferentes. O componente de modelos é o MESMO do outro parceiro,
              apontado para a rota desta fonte. */}
          <Tabs value={sub} onValueChange={(v) => irPara("graph", v)} className="flex flex-col gap-4">
            <TabsList>
              <TabsTrigger value="conexao">{t("Conexão")}</TabsTrigger>
              <TabsTrigger value="templates">{t("Modelos")}</TabsTrigger>
            </TabsList>
            <TabsContent value="conexao" className="mt-0">
              <CanalGraphParceiroClient />
            </TabsContent>
            <TabsContent value="templates" className="mt-0">
              {/* Editar e apagar valem aqui como no outro parceiro: desde a
                  #1734 o alvo resolve o id da variante (nome + idioma) antes de
                  falar com a plataforma, então a tela apaga UMA tradução, não
                  todas (#1728 era este o motivo de ficar desligado). */}
              <TemplatesParceiroClient rota={rotaDeTemplates("graph")} />
            </TabsContent>
          </Tabs>
        </TabsContent>
      )}

      <TabsContent value={ABA_DO_PARCEIRO} className="mt-0">
        <Tabs
          value={secaoParceiro}
          onValueChange={(v) =>
            irPara(ABA_DO_PARCEIRO, v === "whatsapp" ? sub : undefined, v as "whatsapp" | "sociais")
          }
          className="flex flex-col gap-4"
        >
          <TabsList>
            <TabsTrigger value="whatsapp">WhatsApp</TabsTrigger>
            <TabsTrigger value="sociais" className="gap-2">
              <ShareNetwork size={16} weight="regular" className="text-muted-foreground" aria-hidden />
              {t("Redes sociais")}
            </TabsTrigger>
          </TabsList>
          <TabsContent value="whatsapp" className="mt-0">
            <Tabs
              value={sub}
              onValueChange={(v) => irPara(ABA_DO_PARCEIRO, v, "whatsapp")}
              className="flex flex-col gap-4"
            >
              <TabsList>
                <TabsTrigger value="conexao">{t("Conexão")}</TabsTrigger>
                <TabsTrigger value="templates">{t("Modelos do parceiro")}</TabsTrigger>
              </TabsList>
              <TabsContent value="conexao" className="mt-0">
                <CanalParceiroClient />
              </TabsContent>
              <TabsContent value="templates" className="mt-0">
                <TemplatesParceiroClient />
              </TabsContent>
            </Tabs>
          </TabsContent>
          <TabsContent value="sociais" className="mt-0">
            <RedesSociaisClient />
          </TabsContent>
        </Tabs>
      </TabsContent>

      <TabsContent value="oficial" className="mt-0">
        <Tabs value={sub} onValueChange={(v) => irPara("oficial", v)} className="flex flex-col gap-4">
          <TabsList>
            <TabsTrigger value="conexao">{t("Conexão")}</TabsTrigger>
            {/* "Templates da Meta", não "Templates": a barra lateral já tem um item
                com esse nome que significa OUTRA coisa — respostas rápidas salvas
                pelo atendente (`/app/templates`). Dois conceitos com o mesmo rótulo
                fazem o operador clicar no errado e concluir que a tela está quebrada.
                A colisão é anterior a esta mudança; o que dá para fazer aqui é não
                agravá-la. */}
            <TabsTrigger value="templates">{t("Templates da Meta")}</TabsTrigger>
          </TabsList>
          <TabsContent value="conexao" className="mt-0">
            <CanalOficialClient />
          </TabsContent>
          <TabsContent value="templates" className="mt-0">
            <TemplatesClient />
          </TabsContent>
        </Tabs>
      </TabsContent>
    </Tabs>
  );
}

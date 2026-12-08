"use client";
import type { ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  ChatCircle,
  EnvelopeSimple,
  InstagramLogo,
  MetaLogo,
  Phone,
  PhoneIncoming,
  PlugsConnected,
  TelegramLogo,
  TiktokLogo,
  WhatsappLogo,
} from "@/lib/ui/icons";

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

function AbaDeCanal({ value, label, logo }: { value: string; label: string; logo: ReactNode }) {
  return (
    <TabsTrigger value={value} className="gap-2">
      <span aria-hidden="true" className="inline-flex shrink-0 items-center gap-1">
        {logo}
      </span>
      <span>{label}</span>
    </TabsTrigger>
  );
}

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
}: {
  wahaConfigured: boolean;
  wacallsConfigured: boolean;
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
  const aba =
    abaParam === "sociais"
      ? "sociais"
      : abaParam === "oficial"
      ? "oficial"
      : abaParam === "parceiro"
        ? "parceiro"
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
  const sub = params.get("sub") === "templates" ? "templates" : "conexao";

  const irPara = (proximaAba: string, proximaSub?: string): void => {
    const q = new URLSearchParams();
    if (proximaAba !== "numeros") q.set("aba", proximaAba);
    if (proximaSub && proximaSub !== "conexao") q.set("sub", proximaSub);
    const qs = q.toString();
    // `scroll: false`: trocar de aba não é navegar para outra página; jogar o
    // usuário para o topo a cada clique faz a tela parecer que recarregou.
    router.replace(qs ? `/app/connections?${qs}` : "/app/connections", { scroll: false });
  };

  return (
    <Tabs value={aba} onValueChange={(v) => irPara(v, sub)} className="flex flex-col gap-4">
      <TabsList className="h-auto max-w-full flex-wrap justify-start">
        <AbaDeCanal
          value="numeros"
          label={t("Números por QR")}
          logo={<WhatsappLogo size={16} weight="fill" className="text-[#25d366]" />}
        />
        <AbaDeCanal
          value="oficial"
          label={t("API Oficial (Meta)")}
          logo={<MetaLogo size={16} weight="fill" className="text-[#0866ff]" />}
        />
        <AbaDeCanal
          value="telegram"
          label={t("Telegram")}
          logo={<TelegramLogo size={16} weight="fill" className="text-[#229ed9]" />}
        />
        <AbaDeCanal
          value="email"
          label={t("E-mail")}
          logo={<EnvelopeSimple size={16} weight="fill" className="text-muted-foreground" />}
        />
        <AbaDeCanal
          value="widget"
          label={t("Chat do Site")}
          logo={<ChatCircle size={16} weight="fill" className="text-primary" />}
        />
        <AbaDeCanal
          value="parceiro"
          label={t("Provedor parceiro")}
          logo={<PlugsConnected size={16} weight="fill" className="text-muted-foreground" />}
        />
        <AbaDeCanal
          value="telefonia"
          label={t("Telefone")}
          logo={<Phone size={16} weight="fill" className="text-muted-foreground" />}
        />
        <AbaDeCanal
          value="sociais"
          label={t("Redes sociais")}
          logo={
            <>
              <InstagramLogo size={16} weight="fill" className="text-[#c13584]" />
              <TiktokLogo size={16} weight="fill" className="text-foreground" />
            </>
          }
        />
        <AbaDeCanal
          value="voz"
          label={t("Chamada de voz")}
          logo={<PhoneIncoming size={16} weight="fill" className="text-primary" />}
        />
        {graphParceiro && (
          <AbaDeCanal
            value="graph"
            label={graphParceiro.label}
            logo={<MetaLogo size={16} weight="fill" className="text-[#0866ff]" />}
          />
        )}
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
      <TabsContent value="sociais" className="mt-0"><RedesSociaisClient /></TabsContent>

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

      <TabsContent value="parceiro" className="mt-0">
        {/* Sub-abas como no canal oficial, e pelo mesmo motivo: conectar e
            gerenciar definições são tarefas diferentes, e empilhá-las numa tela
            só faz a segunda sumir abaixo da dobra. O rótulo diz "do parceiro"
            para não colidir com "Templates" da barra lateral, que significa
            OUTRA coisa (respostas rápidas do atendente). */}
        <Tabs value={sub} onValueChange={(v) => irPara("parceiro", v)} className="flex flex-col gap-4">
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

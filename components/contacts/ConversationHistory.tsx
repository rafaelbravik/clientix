"use client";

import Link from "next/link";
import { format } from "date-fns";
import { useT } from "@/hooks/i18n/useT";
import { useContactConversations } from "@/hooks/contacts/useContactConversations";
import { ChannelLogo } from "@/components/inbox/ChannelLogo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

interface Props {
  contactId: string;
}

const STATUS_LABEL: Record<string, string> = {
  open: "Aberta",
  pending: "Aberta",
  claimed: "Aberta",
  ai_handling: "Aberta",
  resolved: "Resolvida",
  closed: "Fechada",
  archived: "Arquivada",
};

export function ConversationHistory({ contactId }: Props) {
  const t = useT();
  const query = useContactConversations(contactId);

  if (query.isLoading) {
    return (
      <Card className="space-y-3 p-4">
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
      </Card>
    );
  }

  if (query.isError) {
    return (
      <Card className="p-4">
        <h2 className="font-semibold">{t("Histórico de atendimentos")}</h2>
        <p className="mt-2 text-sm text-error-fg">{t("Não foi possível carregar o histórico de atendimentos.")}</p>
        <Button size="sm" variant="outline" className="mt-3" onClick={() => void query.refetch()}>
          {t("Tentar novamente")}
        </Button>
      </Card>
    );
  }

  const items = query.data?.data ?? [];
  return (
    <Card className="p-4">
      <div>
        <h2 className="font-semibold">{t("Histórico de atendimentos")}</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("Cada conversa mantém seu canal e histórico, vinculados a este contato.")}
        </p>
      </div>
      {items.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">
          {t("Ainda não há conversas individuais para este contato.")}
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-border">
          {items.map((item) => {
            const quando = item.last_message_at ?? item.created_at;
            return (
              <li key={item.id}>
                <Link
                  href={`/app/inbox?id=${item.id}`}
                  className="flex min-w-0 items-start gap-3 py-3 first:pt-0 last:pb-0 hover:bg-muted/30"
                >
                  <ChannelLogo
                    channel={item.channel_sessions}
                    size={16}
                    showLabel
                    className="mt-0.5 gap-1"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline" className="h-5 px-1.5 text-[10px]">
                        {t(STATUS_LABEL[item.status] ?? "Aberta")}
                      </Badge>
                    </span>
                    <span className="mt-1 block truncate text-sm text-muted-foreground">
                      {item.last_message_preview?.trim() || t("Sem mensagens ainda.")}
                    </span>
                    <time className="mt-1 block text-xs text-muted-foreground" dateTime={quando}>
                      {format(new Date(quando), "dd/MM/yyyy HH:mm")}
                    </time>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

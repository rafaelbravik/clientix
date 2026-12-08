"use client";

import { ChatCircle, EnvelopeSimple, InstagramLogo, MessengerLogo, PaperPlaneTilt, TiktokLogo, WhatsappLogo } from "@/lib/ui/icons";
import { channelBrand } from "@/lib/channels/presentation";
import { useT } from "@/hooks/i18n/useT";
import { cn } from "@/lib/utils";
import type { ChannelSummary } from "@/hooks/inbox/useConversationsRealtime";

const brands = {
  whatsapp: { Icon: WhatsappLogo, label: "WhatsApp", color: "text-[#128c4a] dark:text-[#25d366]" },
  instagram: { Icon: InstagramLogo, label: "Instagram", color: "text-[#c13584] dark:text-[#f472b6]" },
  messenger: { Icon: MessengerLogo, label: "Messenger", color: "text-[#0866ff] dark:text-[#60a5fa]" },
  telegram: { Icon: PaperPlaneTilt, label: "Telegram", color: "text-[#229ed9] dark:text-[#38bdf8]" },
  email: { Icon: EnvelopeSimple, label: "E-mail", color: "text-[#ea4335] dark:text-[#f87171]" },
  tiktok: { Icon: TiktokLogo, label: "TikTok", color: "text-foreground" },
  widget: { Icon: ChatCircle, label: "WebChat", color: "text-primary" },
  unknown: { Icon: ChatCircle, label: "Canal", color: "text-muted-foreground" },
};

export function ChannelLogo({ channel, size = 18, className, showLabel = false }: {
  channel?: ChannelSummary | null;
  size?: number;
  className?: string;
  showLabel?: boolean;
}) {
  const t = useT();
  const { Icon, label, color } = brands[channelBrand(channel)];
  const name = label === "Canal" ? t("Canal") : label;
  return (
    <span
      role="img"
      aria-label={name}
      title={name}
      className={cn("inline-flex shrink-0 items-center justify-center", color, className)}
    >
      <Icon size={size} weight="fill" aria-hidden />
      {showLabel && <span className="text-xs font-medium">{t(name)}</span>}
    </span>
  );
}

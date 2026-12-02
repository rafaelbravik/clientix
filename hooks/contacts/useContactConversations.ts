"use client";

import { useQuery } from "@tanstack/react-query";
import { showApiError } from "@/components/feedback/ApiErrorToast";
import { apiClient } from "@/lib/api/client";
import type { ChannelSummary } from "@/hooks/inbox/useConversationsRealtime";

export interface ContactConversationHistoryItem {
  id: string;
  channel: string;
  status: string;
  last_message_at: string | null;
  last_message_preview: string | null;
  created_at: string;
  channel_sessions: ChannelSummary | null;
}

export function useContactConversations(contactId: string) {
  return useQuery({
    queryKey: ["contact", contactId, "conversations"],
    enabled: Boolean(contactId),
    retry: false,
    queryFn: async () => {
      try {
        return await apiClient.get<{ data: ContactConversationHistoryItem[] }>(
          `/api/v1/contacts/${contactId}/conversations`,
        );
      } catch (err) {
        showApiError(err);
        throw err;
      }
    },
  });
}

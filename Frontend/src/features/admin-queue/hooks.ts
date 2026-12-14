"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { adminQueueApi } from "./api";
import { presentError } from "@/i18n/errors";
import { currentMessages } from "@/i18n/provider";
import { toast } from "@/lib/toast-store";

const QUERY_KEY = ["admin-queue"] as const;

function errorMessage(error: unknown, fallback: string) {
  return presentError(error, fallback, undefined, { 409: currentMessages().common.stateChanged });
}

export function useAdminQueueOverview() {
  return useQuery({
    queryKey: QUERY_KEY,
    queryFn: adminQueueApi.overview,
    refetchInterval: 5_000,
  });
}

export function useMoveQueueEntryToFront() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (queueEntryId: number) => adminQueueApi.moveToFront(queueEntryId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
      toast.success(currentMessages().toasts.queuePrioritized);
    },
    onError: (error) => toast.error(errorMessage(error, currentMessages().toasts.queueReorderFailed)),
  });
}

export function useMoveQueueEntryAfter() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      queueEntryId,
      targetQueueEntryId,
    }: {
      queueEntryId: number;
      targetQueueEntryId: number;
    }) => adminQueueApi.moveAfter(queueEntryId, targetQueueEntryId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
      toast.success(currentMessages().toasts.queueReordered);
    },
    onError: (error) => toast.error(errorMessage(error, currentMessages().toasts.queueReorderFailed)),
  });
}

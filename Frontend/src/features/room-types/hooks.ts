"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { roomTypesApi } from "./api";
import { toast } from "@/lib/toast-store";
import { presentError } from "@/i18n/errors";
import { currentMessages } from "@/i18n/provider";
import type { CreateRoomTypePayload, UpdateRoomTypePayload } from "./types";

const QUERY_KEY = ["room-types"];

function errorMessage(err: unknown, fallback: string) {
  return presentError(err, fallback);
}

export function useRoomTypes() {
  return useQuery({ queryKey: QUERY_KEY, queryFn: roomTypesApi.list });
}

export function useCreateRoomType() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateRoomTypePayload) => roomTypesApi.create(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
      toast.success(currentMessages().toasts.roomTypeCreated);
    },
    onError: (err) => toast.error(errorMessage(err, currentMessages().toasts.roomTypeCreateFailed)),
  });
}

export function useUpdateRoomType() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: UpdateRoomTypePayload }) =>
      roomTypesApi.update(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
      toast.success(currentMessages().toasts.roomTypeUpdated);
    },
    onError: (err) => toast.error(errorMessage(err, currentMessages().toasts.updateFailed)),
  });
}

export function useDeleteRoomType() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => roomTypesApi.remove(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
      toast.success(currentMessages().toasts.roomTypeDeleted);
    },
    onError: (err) => toast.error(errorMessage(err, currentMessages().toasts.deleteFailed)),
  });
}

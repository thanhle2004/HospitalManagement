"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { roomsApi } from "./api";
import { toast } from "@/lib/toast-store";
import { presentError } from "@/i18n/errors";
import { currentMessages } from "@/i18n/provider";
import type { CreateRoomPayload, RoomStatus, UpdateRoomPayload } from "./types";

const QUERY_KEY = ["rooms"];

function errorMessage(err: unknown, fallback: string) {
  return presentError(err, fallback);
}

export function useRooms() {
  return useQuery({ queryKey: QUERY_KEY, queryFn: roomsApi.list });
}

export function useCreateRoom() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateRoomPayload) => roomsApi.create(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
      toast.success(currentMessages().toasts.roomCreated);
    },
    onError: (err) => toast.error(errorMessage(err, currentMessages().toasts.roomCreateFailed)),
  });
}

export function useUpdateRoom() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: UpdateRoomPayload }) =>
      roomsApi.update(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
      toast.success(currentMessages().toasts.roomUpdated);
    },
    onError: (err) => toast.error(errorMessage(err, currentMessages().toasts.updateFailed)),
  });
}

export function useUpdateRoomStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: number; status: RoomStatus }) =>
      roomsApi.updateStatus(id, status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
      toast.success(currentMessages().toasts.roomStatusChanged);
    },
    onError: (err) => toast.error(errorMessage(err, currentMessages().toasts.statusChangeFailed)),
  });
}

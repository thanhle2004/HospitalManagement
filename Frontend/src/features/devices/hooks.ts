"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { devicesApi } from "./api";
import { toast } from "@/lib/toast-store";
import { presentError } from "@/i18n/errors";
import { currentMessages } from "@/i18n/provider";
import type { CreateDevicePayload, DeviceStatus, UpdateDevicePayload } from "./types";

const QUERY_KEY = ["devices"];

function errorMessage(err: unknown, fallback: string) {
  return presentError(err, fallback);
}

export function useDevices() {
  return useQuery({ queryKey: QUERY_KEY, queryFn: devicesApi.list });
}

export function useCreateDevice() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateDevicePayload) => devicesApi.create(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
      // Không toast ở đây — UI phải hiện dialog secret trước, xem device-secret-dialog.tsx
    },
    onError: (err) => toast.error(errorMessage(err, currentMessages().toasts.deviceCreateFailed)),
  });
}

export function useUpdateDevice() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateDevicePayload }) =>
      devicesApi.update(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
      toast.success(currentMessages().toasts.deviceUpdated);
    },
    onError: (err) => toast.error(errorMessage(err, currentMessages().toasts.updateFailed)),
  });
}

export function useUpdateDeviceStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: DeviceStatus }) =>
      devicesApi.updateStatus(id, status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
      toast.success(currentMessages().toasts.deviceStatusChanged);
    },
    onError: (err) => toast.error(errorMessage(err, currentMessages().toasts.statusChangeFailed)),
  });
}

export function useRegenerateDeviceSecret() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => devicesApi.regenerateSecret(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
      // Không toast — dialog secret tự hiển thị kết quả
    },
    onError: (err) => toast.error(errorMessage(err, currentMessages().toasts.deviceSecretFailed)),
  });
}

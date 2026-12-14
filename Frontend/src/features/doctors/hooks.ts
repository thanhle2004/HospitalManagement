"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { doctorsApi } from "./api";
import { toast } from "@/lib/toast-store";
import { presentError } from "@/i18n/errors";
import { currentMessages } from "@/i18n/provider";
import type { CreateDoctorPayload } from "./types";

const QUERY_KEY = ["doctors"];

function errorMessage(err: unknown, fallback: string) {
  return presentError(err, fallback);
}

export function useDoctors() {
  return useQuery({ queryKey: QUERY_KEY, queryFn: doctorsApi.list });
}

export function useCreateDoctor() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateDoctorPayload) => doctorsApi.create(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
      toast.success(currentMessages().toasts.doctorCreated);
    },
    onError: (err) => toast.error(errorMessage(err, currentMessages().toasts.accountCreateFailed)),
  });
}

export function useLockDoctor() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => doctorsApi.lock(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
      toast.success(currentMessages().toasts.accountLocked);
    },
    onError: (err) => toast.error(errorMessage(err, currentMessages().toasts.accountLockFailed)),
  });
}

export function useUnlockDoctor() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => doctorsApi.unlock(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
      toast.success(currentMessages().toasts.accountUnlocked);
    },
    onError: (err) => toast.error(errorMessage(err, currentMessages().toasts.accountUnlockFailed)),
  });
}

"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { patientTypesApi } from "./api";
import { toast } from "@/lib/toast-store";
import { presentError } from "@/i18n/errors";
import { currentMessages } from "@/i18n/provider";
import type { CreatePatientTypePayload, UpdatePatientTypePayload } from "./types";

const QUERY_KEY = ["patient-types"];

function errorMessage(err: unknown, fallback: string) {
  return presentError(err, fallback);
}

export function usePatientTypes() {
  return useQuery({ queryKey: QUERY_KEY, queryFn: patientTypesApi.list });
}

export function useCreatePatientType() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreatePatientTypePayload) => patientTypesApi.create(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
      toast.success(currentMessages().toasts.patientTypeCreated);
    },
    onError: (err) => toast.error(errorMessage(err, currentMessages().toasts.patientTypeCreateFailed)),
  });
}

export function useUpdatePatientType() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: UpdatePatientTypePayload }) =>
      patientTypesApi.update(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
      toast.success(currentMessages().toasts.patientTypeUpdated);
    },
    onError: (err) => toast.error(errorMessage(err, currentMessages().toasts.updateFailed)),
  });
}

export function useDeletePatientType() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => patientTypesApi.remove(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
      toast.success(currentMessages().toasts.patientTypeDeleted);
    },
    onError: (err) => toast.error(errorMessage(err, currentMessages().toasts.deleteFailed)),
  });
}

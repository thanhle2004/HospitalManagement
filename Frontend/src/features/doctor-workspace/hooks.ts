"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { presentError } from "@/i18n/errors";
import { currentMessages } from "@/i18n/provider";
import { toast } from "@/lib/toast-store";
import { doctorWorkspaceApi } from "./api";

const DUTY_KEY = ["doctor-duty-assignments"] as const;
const QUEUE_KEY = ["doctor-queue"] as const;

function errorMessage(error: unknown, fallback: string) {
  // 409 here means the visit/room moved on (another action or the scanner won the race).
  return presentError(error, fallback, undefined, { 409: currentMessages().common.stateChanged });
}

export function useDoctorDutyAssignments() {
  return useQuery({
    queryKey: DUTY_KEY,
    queryFn: doctorWorkspaceApi.dutyAssignments,
    refetchInterval: 15_000,
  });
}

export function useConfirmDutyRoom() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: doctorWorkspaceApi.confirmRoom,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: DUTY_KEY });
      queryClient.invalidateQueries({ queryKey: QUEUE_KEY });
      toast.success(currentMessages().toasts.dutyRoomConfirmed);
    },
    onError: (error) =>
      toast.error(errorMessage(error, currentMessages().toasts.dutyRoomConfirmFailed)),
  });
}

export function useDoctorQueue(enabled: boolean) {
  return useQuery({
    queryKey: QUEUE_KEY,
    queryFn: doctorWorkspaceApi.queue,
    enabled,
    refetchInterval: enabled ? 5_000 : false,
  });
}

export function useStartExam() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: doctorWorkspaceApi.startExam,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUEUE_KEY });
      toast.success(currentMessages().toasts.examStarted);
    },
    onError: (error) =>
      toast.error(errorMessage(error, currentMessages().toasts.examStartFailed)),
  });
}

export function useCompleteExam() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: doctorWorkspaceApi.completeExam,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUEUE_KEY });
      toast.success(currentMessages().toasts.examCompleted);
    },
    onError: (error) =>
      toast.error(errorMessage(error, currentMessages().toasts.examCompleteFailed)),
  });
}

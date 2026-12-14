"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { simulationApi } from "./api";
import { presentError } from "@/i18n/errors";
import { currentMessages } from "@/i18n/provider";
import { toast } from "@/lib/toast-store";
import { isLiveSnapshot, type BenchmarkAlgorithm, type BenchmarkRequest, type CreateSimulationRunPayload, type SimulationSpeed } from "./types";

const LIST_KEY = ["simulation-runs"] as const;
const DETAIL_KEY = (id: string) => ["simulation-runs", id] as const;
const VIOLATIONS_KEY = (id: string) => ["simulation-runs", id, "violations"] as const;

function errorMessage(error: unknown, fallback: string) {
  return presentError(error, fallback);
}

/** Danh sách run — không cần poll nhanh, danh sách ít thay đổi so với 1 run đang chạy. */
export function useSimulationRuns() {
  return useQuery({
    queryKey: LIST_KEY,
    queryFn: simulationApi.list,
    refetchInterval: 10_000,
  });
}

export function useRunBenchmark() {
  return useMutation({
    mutationFn: (payload: BenchmarkRequest & { algorithm: BenchmarkAlgorithm }) => simulationApi.runBenchmark(payload),
  });
}

export function useCompareBenchmark() {
  return useMutation({
    mutationFn: (payload: BenchmarkRequest & { algorithms: BenchmarkAlgorithm[] }) => simulationApi.compareBenchmark(payload),
  });
}

/**
 * Chi tiết + trạng thái 1 run. Đây là nguồn cập nhật "trực tiếp" DUY NHẤT
 * hiện tại (xem socket.ts) — poll nhanh (1s) trong lúc còn khả năng đang
 * chạy/tạm dừng, giãn ra khi đã kết thúc hẳn (không còn gì đổi nữa).
 */
export function useSimulationRun(id: string | null) {
  return useQuery({
    queryKey: id ? DETAIL_KEY(id) : ["simulation-runs", "none"],
    queryFn: () => simulationApi.detail(id as string),
    enabled: !!id,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      const stillGoing =
        !status || status === "PENDING" || status === "PREPARING" || status === "RUNNING" ||
        status === "PAUSED" || status === "DRAINING" || status === "STOPPING";
      return stillGoing ? 1_000 : false;
    },
  });
}

export function useSimulationViolations(id: string | null) {
  return useQuery({
    queryKey: id ? VIOLATIONS_KEY(id) : ["simulation-runs", "none", "violations"],
    queryFn: () => simulationApi.violations(id as string),
    enabled: !!id,
    refetchInterval: 5_000,
  });
}

export function useCreateSimulationRun() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateSimulationRunPayload) => simulationApi.create(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: LIST_KEY });
    },
    onError: (error) => toast.error(errorMessage(error, currentMessages().toasts.simulationCreateFailed)),
  });
}

export function useCompareSimulationRuns() {
  return useMutation({
    mutationFn: (payload: Omit<CreateSimulationRunPayload, "mode">) =>
      simulationApi.compare(payload),
    onError: (error) =>
      toast.error(errorMessage(error, currentMessages().toasts.simulationCompareFailed)),
  });
}

/** start/stop/pause/resume/step/speed — gộp chung 1 hook vì đều thao tác
 * trên CÙNG 1 run và đều chỉ cần invalidate lại DETAIL_KEY sau khi thành công. */
export function useSimulationRunControls(id: string) {
  const queryClient = useQueryClient();
  const invalidate = () => queryClient.invalidateQueries({ queryKey: DETAIL_KEY(id) });

  const start = useMutation({
    mutationFn: () => simulationApi.start(id),
    onSuccess: () => {
      invalidate();
      toast.success(currentMessages().toasts.simulationStarted);
    },
    onError: (error) => toast.error(errorMessage(error, currentMessages().toasts.simulationStartFailed)),
  });
  const stop = useMutation({
    mutationFn: () => simulationApi.stop(id),
    onSuccess: invalidate,
    onError: (error) => toast.error(errorMessage(error, currentMessages().toasts.simulationStopFailed)),
  });
  const pause = useMutation({
    mutationFn: () => simulationApi.pause(id),
    onSuccess: invalidate,
    onError: (error) => toast.error(errorMessage(error, currentMessages().toasts.simulationPauseFailed)),
  });
  const resume = useMutation({
    mutationFn: () => simulationApi.resume(id),
    onSuccess: invalidate,
    onError: (error) => toast.error(errorMessage(error, currentMessages().toasts.simulationResumeFailed)),
  });
  const step = useMutation({
    mutationFn: () => simulationApi.step(id),
    onSuccess: invalidate,
    onError: (error) => toast.error(errorMessage(error, currentMessages().toasts.simulationStepFailed)),
  });
  const setSpeed = useMutation({
    mutationFn: (speed: SimulationSpeed) => simulationApi.setSpeed(id, speed),
    onSuccess: invalidate,
    onError: (error) => toast.error(errorMessage(error, currentMessages().toasts.simulationSpeedFailed)),
  });
  const remove = useMutation({
    mutationFn: () => simulationApi.remove(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: LIST_KEY });
      toast.success(currentMessages().toasts.simulationDeleted);
    },
    onError: (error) => toast.error(errorMessage(error, currentMessages().toasts.simulationDeleteFailed)),
  });

  return { start, stop, pause, resume, step, setSpeed, remove };
}

export { isLiveSnapshot };

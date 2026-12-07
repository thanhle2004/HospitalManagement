"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { patientPortalApi } from "../api";
import { patientPortalKeys } from "../hooks";
import { formatDateTime } from "../format";

export function useVisitLifecycle(id: string) {
  return useQuery({ queryKey: ["patient-lifecycle", id], queryFn: () => patientPortalApi.lifecycle(id), refetchInterval: 5_000 });
}

export function VisitLifecycle({ id }: { id: string }) {
  const query = useVisitLifecycle(id);
  const client = useQueryClient();
  const mutation = useMutation({
    mutationFn: (action: "resume" | "cancel") => patientPortalApi[action](id, query.data!.lifecycleVersion),
    onSettled: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ["patient-lifecycle", id] }),
        client.invalidateQueries({ queryKey: patientPortalKeys.visits }),
      ]);
    },
  });
  const data = query.data;
  return <section className="mt-4 space-y-3 rounded-2xl border bg-white p-4 text-sm">
    {data?.currentAssignment?.checkInDeadlineAt ? <p>Hạn check-in: {formatDateTime(data.currentAssignment.checkInDeadlineAt)}</p> : null}
    <p className="text-xs text-slate-500">Vị trí hàng đợi và thời gian chờ hiện chưa được API bệnh nhân cung cấp.</p>
    {query.isError ? <p role="alert">Không cập nhật được trạng thái. Kiểm tra kết nối và thử lại.</p> : null}
    {data?.canResume ? <button disabled={mutation.isPending || query.isFetching} className="rounded-xl bg-sky-700 p-3 text-white disabled:opacity-50" onClick={() => mutation.mutate("resume")}>Tiếp tục lượt khám</button> : null}
    {data?.canCancel ? <button disabled={mutation.isPending || query.isFetching} className="ml-2 rounded-xl border border-red-200 p-3 text-red-700 disabled:opacity-50" onClick={() => { if (window.confirm("Bạn muốn huỷ lượt khám? Các bước đã hoàn thành sẽ được giữ lại.")) mutation.mutate("cancel"); }}>Huỷ lượt khám</button> : null}
    {mutation.isError ? <p role="alert" className="text-red-700">{mutation.error.message}</p> : null}
    {mutation.isSuccess ? <p role="status">Đã cập nhật lượt khám.</p> : null}
  </section>;
}

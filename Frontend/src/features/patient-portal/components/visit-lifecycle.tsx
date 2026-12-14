"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { patientPortalApi } from "../api";
import { patientPortalKeys } from "../hooks";
import { useI18n } from "@/i18n/provider";
import { presentError } from "@/i18n/errors";
import { formatDateTime } from "../format";

export function useVisitLifecycle(id: string) {
  return useQuery({ queryKey: ["patient-lifecycle", id], queryFn: () => patientPortalApi.lifecycle(id), refetchInterval: 5_000 });
}

export function VisitLifecycle({ id }: { id: string }) {
  const { t: all, intl } = useI18n();
  const t = all.patientPortal.lifecycle;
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
    {data?.currentAssignment?.checkInDeadlineAt ? <p>{t.deadline(formatDateTime(data.currentAssignment.checkInDeadlineAt, intl))}</p> : null}
    <p className="text-xs text-slate-500">{t.queueNotice}</p>
    {query.isError ? <p role="alert">{t.statusFailed}</p> : null}
    {data?.canResume ? <button disabled={mutation.isPending || query.isFetching} className="rounded-xl bg-sky-700 p-3 text-white disabled:opacity-50" onClick={() => mutation.mutate("resume")}>{t.resume}</button> : null}
    {data?.canCancel ? <button disabled={mutation.isPending || query.isFetching} className="ml-2 rounded-xl border border-red-200 p-3 text-red-700 disabled:opacity-50" onClick={() => { if (window.confirm(t.cancelConfirm)) mutation.mutate("cancel"); }}>{t.cancel}</button> : null}
    {mutation.isError ? <p role="alert" className="text-red-700">{presentError(mutation.error, t.failed, all)}</p> : null}
    {mutation.isSuccess ? <p role="status">{t.updated}</p> : null}
  </section>;
}

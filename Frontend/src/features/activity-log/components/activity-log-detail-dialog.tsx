"use client";

import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import type { ActivityLogItem } from "../types";
import { useI18n } from "@/i18n/provider";

function formatDateTime(value: string, intl: string) {
  return new Date(value).toLocaleString(intl, {
    dateStyle: "medium",
    timeStyle: "medium",
  });
}

function metadataText(metadata: unknown | null, empty: string) {
  if (metadata === null) return empty;
  try {
    return JSON.stringify(metadata, null, 2);
  } catch {
    return String(metadata);
  }
}

export function ActivityLogDetailDialog({
  log,
  open,
  onOpenChange,
}: {
  log: ActivityLogItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t: all, intl } = useI18n();
  const t = all.activity.detail;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[90vh] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto"
        title={t.title}
        description={t.description}
      >
        {log && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="info">{log.action}</Badge>
              <span className="text-sm text-slate-500">{formatDateTime(log.createdAt, intl)}</span>
            </div>

            <dl className="grid gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
              <div>
                <dt className="text-xs font-medium text-slate-500">{t.entity}</dt>
                <dd className="mt-1 text-sm text-slate-900">{log.entity}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">{t.entityId}</dt>
                <dd className="mt-1 break-all font-mono text-xs text-slate-900">{log.entityId}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">{t.actor}</dt>
                <dd className="mt-1 break-all font-mono text-xs text-slate-900">
                  {log.userId ?? all.activity.system}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">{t.ip}</dt>
                <dd className="mt-1 text-sm text-slate-900">{log.ipAddress ?? t.notRecorded}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs font-medium text-slate-500">{t.userAgent}</dt>
                <dd className="mt-1 break-words text-xs text-slate-700">
                  {log.userAgent ?? t.notRecorded}
                </dd>
              </div>
            </dl>

            <div>
              <h3 className="text-sm font-semibold text-slate-900">{t.metadata}</h3>
              <pre className="mt-2 max-h-72 overflow-auto rounded-xl bg-slate-950 p-4 text-xs leading-5 text-slate-100">
                {metadataText(log.metadata, t.noMetadata)}
              </pre>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

"use client";

import { FormEvent, useState } from "react";
import { ChevronLeft, ChevronRight, CircleAlert, Eye, Filter, ScrollText, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ActivityLogDetailDialog } from "@/features/activity-log/components/activity-log-detail-dialog";
import { useActivityLogs } from "@/features/activity-log/hooks";
import type { ActivityLogItem } from "@/features/activity-log/types";
import { useI18n } from "@/i18n/provider";

const PAGE_SIZE = 20;

function formatDateTime(value: string, intl: string) {
  return new Date(value).toLocaleString(intl, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function ActivityLogsPage() {
  const [draftEntity, setDraftEntity] = useState("");
  const { t: all, intl } = useI18n();
  const t = all.activity;
  const [draftEntityId, setDraftEntityId] = useState("");
  const [draftUserId, setDraftUserId] = useState("");
  const [draftAction, setDraftAction] = useState("");
  const [filters, setFilters] = useState({ entity: "", entityId: "", userId: "", action: "" });
  const [sort, setSort] = useState<"asc" | "desc" | "">("desc");
  const [page, setPage] = useState(1);
  const [selectedLog, setSelectedLog] = useState<ActivityLogItem | null>(null);

  const logs = useActivityLogs({
    entity: filters.entity || undefined,
    entityId: filters.entityId || undefined,
    userId: filters.userId || undefined,
    action: filters.action || undefined,
    page,
    sort: sort || undefined,
    limit: PAGE_SIZE,
  });
  const totalPages = Math.max(1, Math.ceil((logs.data?.total ?? 0) / PAGE_SIZE));
  const hasFilters = !!filters.entity || !!filters.entityId || !!filters.userId || !!filters.action;

  const applyFilters = (event: FormEvent) => {
    event.preventDefault();
    setFilters({
      entity: draftEntity.trim(),
      entityId: draftEntityId.trim(),
      userId: draftUserId.trim(),
      action: draftAction.trim(),
    });
    setPage(1);
  };

  const clearFilters = () => {
    setDraftEntity("");
    setDraftEntityId("");
    setDraftUserId("");
    setDraftAction("");
    setFilters({ entity: "", entityId: "", userId: "", action: "" });
    setPage(1);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">{t.title}</h1>
        <p className="mt-1 text-sm text-slate-500">{t.subtitle}</p>
      </div>

      <Card>
        <CardContent className="flex items-center gap-3 p-5">
          <div className="rounded-xl bg-indigo-100 p-3">
            <ScrollText className="h-6 w-6 text-indigo-700" />
          </div>
          <div>
            <p className="text-xs text-slate-500">{hasFilters ? t.matching : t.total}</p>
            <p className="text-2xl font-semibold text-slate-900">
              {logs.isLoading ? "…" : logs.data?.total ?? 0}
            </p>
          </div>
        </CardContent>
      </Card>

      <Card className="overflow-hidden">
        <form onSubmit={applyFilters} className="border-b border-slate-200 p-4">
          <div className="grid gap-3 lg:grid-cols-4">
            <Input value={draftAction} onChange={(event) => setDraftAction(event.target.value)} placeholder={t.actionPlaceholder} aria-label={t.actionLabel} />
            <Input
              value={draftEntity}
              onChange={(event) => setDraftEntity(event.target.value)}
              placeholder={t.entityPlaceholder}
              aria-label={t.entityLabel}
            />
            <Input
              value={draftEntityId}
              onChange={(event) => setDraftEntityId(event.target.value)}
              placeholder={t.entityIdPlaceholder}
              aria-label={t.entityIdLabel}
            />
            <Input
              value={draftUserId}
              onChange={(event) => setDraftUserId(event.target.value)}
              placeholder={t.userPlaceholder}
              aria-label={t.userLabel}
            />
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button type="submit">
              <Filter className="h-4 w-4" />
              {t.apply}
            </Button>
            {hasFilters && (
              <Button type="button" variant="outline" onClick={clearFilters}>
                <X className="h-4 w-4" />
                {t.clear}
              </Button>
            )}
          </div>
        </form>
        <div className="flex items-center justify-end gap-2 px-4 py-2 text-sm text-slate-600">
          <label htmlFor="list-sort">{t.time}</label>
          <select id="list-sort" className="h-9 rounded-md border border-slate-300 bg-white px-2"
            value={sort} onChange={(event) => {
              setSort(event.target.value as typeof sort);
              setPage(1);
            }}>
            <option value="desc">{all.common.newest}</option>
            <option value="asc">{all.common.oldest}</option>
          </select>
        </div>

        {logs.isError ? (
          <div className="flex min-h-56 flex-col items-center justify-center gap-3 p-6 text-center">
            <CircleAlert className="h-8 w-8 text-red-600" />
            <p className="text-sm font-medium text-slate-900">{t.loadFailed}</p>
            <Button variant="outline" size="sm" onClick={() => logs.refetch()}>
              {all.common.retry}
            </Button>
          </div>
        ) : (
          <Table key={JSON.stringify([page, sort, filters])}>
            <TableHeader>
              <TableRow>
                <TableHead>{t.time}</TableHead>
                <TableHead>{t.action}</TableHead>
                <TableHead>{t.entity}</TableHead>
                <TableHead>{t.actor}</TableHead>
                <TableHead className="w-24 text-right">{t.details}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {logs.isLoading && (
                <TableRow>
                  <TableCell colSpan={5} className="h-32 text-center text-slate-500">
                    {t.loading}
                  </TableCell>
                </TableRow>
              )}
              {!logs.isLoading && logs.data?.items.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="h-40 text-center text-slate-500">
                    {hasFilters ? t.noMatch : t.empty}
                  </TableCell>
                </TableRow>
              )}
              {logs.data?.items.map((log) => (
                <TableRow key={log.id}>
                  <TableCell className="whitespace-nowrap">{formatDateTime(log.createdAt, intl)}</TableCell>
                  <TableCell>
                    <p className="font-medium text-slate-900">{t.actions[log.action] ?? log.action}</p>
                    <p className="mt-0.5 font-mono text-xs text-slate-400">{log.action}</p>
                  </TableCell>
                  <TableCell>
                    <Badge variant="default">{log.entity}</Badge>
                    <p className="mt-1 max-w-48 truncate font-mono text-xs text-slate-500" title={log.entityId}>
                      {log.entityId}
                    </p>
                  </TableCell>
                  <TableCell>
                    <span className="font-mono text-xs text-slate-600">
                      {log.userId ? `#${log.userId.slice(0, 8)}` : t.system}
                    </span>
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end">
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={t.viewDetail(log.id)}
                        title={t.viewDetailShort}
                        onClick={() => setSelectedLog(log)}
                      >
                        <Eye className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}

        {!logs.isError && (logs.data?.total ?? 0) > 0 && (
          <div className="flex flex-col gap-3 border-t border-slate-200 px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
            <p className="text-slate-500">
              {t.pageSummary(page, totalPages, logs.data?.total ?? 0)}
            </p>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1 || logs.isFetching}
                onClick={() => setPage((current) => current - 1)}
              >
                <ChevronLeft className="h-4 w-4" />
                {t.previousPage}
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages || logs.isFetching}
                onClick={() => setPage((current) => current + 1)}
              >
                {t.nextPage}
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </Card>

      <ActivityLogDetailDialog
        log={selectedLog}
        open={!!selectedLog}
        onOpenChange={(nextOpen) => !nextOpen && setSelectedLog(null)}
      />
    </div>
  );
}

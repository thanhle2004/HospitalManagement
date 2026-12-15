"use client";
import { useTableFilter } from "@/components/ui/use-table-filter";

import { useMemo, useState } from "react";
import {
  Activity,
  ArrowDownToLine,
  ArrowUpToLine,
  CircleAlert,
  Clock3,
  DoorOpen,
  RefreshCw,
  UsersRound,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Select } from "@/components/ui/select";
import {
  useAdminQueueOverview,
  useMoveQueueEntryAfter,
  useMoveQueueEntryToFront,
} from "@/features/admin-queue/hooks";
import type { AdminQueueEntry, AssignmentStatus } from "@/features/admin-queue/types";
import { useT } from "@/i18n/provider";
import type { Messages } from "@/i18n/messages";

const STATUS_BADGE: Record<
  AssignmentStatus,
  "default" | "info" | "success" | "warning" | "destructive"
> = {
  WAITING: "default",
  CHECKED_IN: "info",
  IN_PROGRESS: "success",
  COMPLETED: "success",
  CANCELLED: "destructive",
  EXPIRED: "warning",
};

interface QueueRoomGroup {
  room: AdminQueueEntry["room"];
  roomType: AdminQueueEntry["roomType"];
  entries: AdminQueueEntry[];
}

type ReorderRequest =
  | { mode: "front"; entry: AdminQueueEntry }
  | { mode: "after"; entry: AdminQueueEntry; target: AdminQueueEntry };

function waitingTime(checkedInAt: string | null, t: Messages["queue"]) {
  if (!checkedInAt) return t.noCheckIn;
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(checkedInAt).getTime()) / 60_000));
  if (minutes < 60) return t.waitedMinutes(minutes);
  return t.waitedHours(Math.floor(minutes / 60), minutes % 60);
}

export default function AdminQueuePage() {
  const queue = useAdminQueueOverview();
  const all = useT();
  const t = all.queue;
  const moveToFront = useMoveQueueEntryToFront();
  const moveAfter = useMoveQueueEntryAfter();
  const [selectedTargets, setSelectedTargets] = useState<Record<number, string>>({});
  const [reorderRequest, setReorderRequest] = useState<ReorderRequest | null>(null);

  const roomGroups = useMemo(() => {
    const groups = new Map<number, QueueRoomGroup>();
    for (const entry of queue.data ?? []) {
      const current = groups.get(entry.room.id);
      if (current) {
        current.entries.push(entry);
      } else {
        groups.set(entry.room.id, {
          room: entry.room,
          roomType: entry.roomType,
          entries: [entry],
        });
      }
    }
    return [...groups.values()].map((group) => ({
      ...group,
      entries: group.entries.sort((a, b) => {
        if (a.status === "IN_PROGRESS" && b.status !== "IN_PROGRESS") return -1;
        if (b.status === "IN_PROGRESS" && a.status !== "IN_PROGRESS") return 1;
        return a.position - b.position;
      }),
    }));
  }, [queue.data]);

  const rooms = all.facilities.rooms;
  const roomList = useTableFilter(
    roomGroups,
    ({ room, roomType }) => [room.roomNumber, room.name, roomType.name].join(" "),
    ({ room }) => room.roomNumber,
    all.common.search + " · " + [rooms.roomNumber, rooms.roomName, rooms.roomType].join(", "),
    rooms.roomNumber + " (A–Z)", "",
  );

  const waitingCount =
    queue.data?.filter((entry) => entry.status === "WAITING" || entry.status === "CHECKED_IN")
      .length ?? 0;
  const inProgressCount =
    queue.data?.filter((entry) => entry.status === "IN_PROGRESS").length ?? 0;
  const isReordering = moveToFront.isPending || moveAfter.isPending;

  const confirmReorder = () => {
    if (!reorderRequest) return;
    if (reorderRequest.mode === "front") {
      moveToFront.mutate(reorderRequest.entry.queueEntryId, {
        onSuccess: () => setReorderRequest(null),
      });
      return;
    }
    moveAfter.mutate(
      {
        queueEntryId: reorderRequest.entry.queueEntryId,
        targetQueueEntryId: reorderRequest.target.queueEntryId,
      },
      {
        onSuccess: () => {
          setSelectedTargets((current) => ({
            ...current,
            [reorderRequest.entry.queueEntryId]: "",
          }));
          setReorderRequest(null);
        },
      },
    );
  };

  const confirmationDescription =
    reorderRequest?.mode === "front"
      ? t.confirmFront(reorderRequest.entry.patient.fullName, reorderRequest.entry.room.roomNumber)
      : reorderRequest?.mode === "after"
        ? t.confirmAfter(reorderRequest.entry.patient.fullName, reorderRequest.target.patient.fullName, reorderRequest.entry.room.roomNumber)
        : "";

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">{t.title}</h1>
          <p className="mt-1 text-sm text-slate-500">{t.subtitle}</p>
        </div>
        <Button
          variant="outline"
          size="sm"
          isLoading={queue.isFetching}
          onClick={() => queue.refetch()}
        >
          <RefreshCw className="h-4 w-4" />
          {t.refresh}
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <div className="rounded-lg bg-slate-100 p-2">
              <DoorOpen className="h-5 w-5 text-slate-700" />
            </div>
            <div>
              <p className="text-xs text-slate-500">{t.roomsWithQueue}</p>
              <p className="text-xl font-semibold text-slate-900">{queue.isLoading ? "…" : roomGroups.length}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <div className="rounded-lg bg-amber-100 p-2">
              <UsersRound className="h-5 w-5 text-amber-700" />
            </div>
            <div>
              <p className="text-xs text-slate-500">{t.waiting}</p>
              <p className="text-xl font-semibold text-slate-900">{queue.isLoading ? "…" : waitingCount}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <div className="rounded-lg bg-green-100 p-2">
              <Activity className="h-5 w-5 text-green-700" />
            </div>
            <div>
              <p className="text-xs text-slate-500">{t.inExam}</p>
              <p className="text-xl font-semibold text-slate-900">{queue.isLoading ? "…" : inProgressCount}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex items-center gap-2 text-xs text-slate-500">
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-green-500" />
        </span>
        {t.autoRefresh}
      </div>

      {queue.isError && (
        <Card>
          <CardContent className="flex min-h-56 flex-col items-center justify-center gap-3 p-6 text-center">
            <CircleAlert className="h-8 w-8 text-red-600" />
            <p className="text-sm font-medium text-slate-900">{t.loadFailed}</p>
            <Button variant="outline" size="sm" onClick={() => queue.refetch()}>
              {all.common.retry}
            </Button>
          </CardContent>
        </Card>
      )}

      {!queue.isError && !queue.isLoading && roomGroups.length === 0 && (
        <Card>
          <CardContent className="flex min-h-56 flex-col items-center justify-center p-6 text-center">
            <UsersRound className="h-9 w-9 text-slate-300" />
            <p className="mt-3 text-sm font-medium text-slate-800">{t.emptyTitle}</p>
            <p className="mt-1 text-xs text-slate-500">{t.emptyHint}</p>
          </CardContent>
        </Card>
      )}

      {queue.isLoading && (
        <Card>
          <CardContent className="flex min-h-56 items-center justify-center p-6 text-sm text-slate-500">
            {t.loading}
          </CardContent>
        </Card>
      )}

      {roomGroups.length > 0 && (
        <Card>
          {roomList.controls}
          {!roomList.rows.length && <p className="p-4 text-center text-sm text-slate-500">{all.common.noResults}</p>}
        </Card>
      )}
      <div className="grid gap-5 xl:grid-cols-2">
        {roomList.rows.map((group) => (
          <Card key={group.room.id} className="overflow-hidden">
            <CardHeader className="flex-row items-center justify-between border-b border-slate-200 bg-slate-50 p-4">
              <div>
                <CardTitle className="text-base">
                  {group.room.roomNumber} · {group.room.name}
                </CardTitle>
                <p className="mt-1 text-xs text-slate-500">{group.roomType.name}</p>
              </div>
              <Badge variant="info">{t.patients(group.entries.length)}</Badge>
            </CardHeader>
            <CardContent className="max-h-[60dvh] divide-y divide-slate-100 overflow-y-auto p-0">
              {group.entries.map((entry, index) => {
                const canMove = entry.status === "WAITING" || entry.status === "CHECKED_IN";
                const targetId = selectedTargets[entry.queueEntryId] ?? "";
                const target = group.entries.find(
                  (candidate) => candidate.queueEntryId === Number(targetId),
                );

                return (
                  <div key={entry.queueEntryId} className="space-y-3 p-4">
                    <div className="flex items-start gap-3">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-sm font-semibold text-slate-700">
                        {index + 1}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-medium text-slate-900">{entry.patient.fullName}</p>
                          <Badge variant={STATUS_BADGE[entry.status]}>{all.status.assignment[entry.status]}</Badge>
                          {entry.source === "MANUAL_ADMIN" && <Badge variant="warning">{t.adjusted}</Badge>}
                        </div>
                        <p className="mt-1 text-xs text-slate-500">
                          {entry.patient.phone} · {entry.roomType.name}
                        </p>
                        <p className="mt-1 inline-flex items-center gap-1 text-xs text-slate-500">
                          <Clock3 className="h-3.5 w-3.5" />
                          {waitingTime(entry.checkedInAt, t)}
                        </p>
                      </div>
                    </div>

                    {canMove && group.entries.length > 1 && (
                      <div className="flex flex-col gap-2 rounded-lg bg-slate-50 p-2 sm:flex-row">
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={isReordering || index === 0}
                          onClick={() => setReorderRequest({ mode: "front", entry })}
                        >
                          <ArrowUpToLine className="h-4 w-4" />
                          {t.toFront}
                        </Button>
                        <div className="min-w-0 flex-1">
                          <Select
                            aria-label={t.newPosition(entry.patient.fullName)}
                            value={targetId}
                            disabled={isReordering}
                            className="h-8 text-xs"
                            onChange={(event) =>
                              setSelectedTargets((current) => ({
                                ...current,
                                [entry.queueEntryId]: event.target.value,
                              }))
                            }
                          >
                            <option value="">{t.placeAfter}</option>
                            {group.entries
                              .filter((candidate) => candidate.queueEntryId !== entry.queueEntryId)
                              .map((candidate) => (
                                <option key={candidate.queueEntryId} value={candidate.queueEntryId}>
                                  {candidate.patient.fullName}
                                </option>
                              ))}
                          </Select>
                        </div>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={!target || isReordering}
                          onClick={() =>
                            target && setReorderRequest({ mode: "after", entry, target })
                          }
                        >
                          <ArrowDownToLine className="h-4 w-4" />
                          {t.move}
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </CardContent>
          </Card>
        ))}
      </div>

      <ConfirmDialog
        open={!!reorderRequest}
        onOpenChange={(nextOpen) => !nextOpen && setReorderRequest(null)}
        title={t.confirmTitle}
        description={confirmationDescription}
        confirmLabel={t.confirmLabel}
        variant="default"
        isLoading={isReordering}
        onConfirm={confirmReorder}
      />
    </div>
  );
}

"use client";
import { useTableFilter } from "@/components/ui/use-table-filter";

import { useState } from "react";
import { CalendarDays, CheckCircle2, Clock3, Plus, Square, Trash2, UsersRound } from "lucide-react";
import {
  useDoctorAssignments,
  useEndDoctorShift,
  useDeleteDoctorAssignment,
} from "@/features/doctor-assignments/hooks";
import { DoctorAssignmentFormDialog } from "@/features/doctor-assignments/components/doctor-assignment-form-dialog";
import type { DoctorAssignment } from "@/features/doctor-assignments/types";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useI18n } from "@/i18n/provider";

function formatDateTime(iso: string, intl: string) {
  return new Date(iso).toLocaleString(intl, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function assignmentState(assignment: DoctorAssignment, now: number) {
  if (new Date(assignment.startTime).getTime() > now) return "upcoming" as const;
  if (!assignment.endTime || new Date(assignment.endTime).getTime() > now) {
    return "active" as const;
  }
  return "completed" as const;
}

export default function DoctorAssignmentsPage() {
  const assignments = useDoctorAssignments();
  const endShift = useEndDoctorShift();
  const deleteMutation = useDeleteDoctorAssignment();
  const { t: all, intl } = useI18n();
  const t = all.assignments;

  const [formOpen, setFormOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DoctorAssignment | null>(null);
  const now = assignments.dataUpdatedAt;
  const activeAssignments =
    assignments.data?.filter((item) => assignmentState(item, now) === "active") ?? [];
  const upcomingCount =
    assignments.data?.filter((item) => assignmentState(item, now) === "upcoming").length ?? 0;
  const confirmedCount = activeAssignments.filter((item) => item.roomConfirmedAt).length;

  const list = useTableFilter(
    assignments.data, (x) => [x.doctor.fullName, x.doctor.email, x.room.name, x.room.roomNumber].join(" "),
    (x) => x.doctor.fullName ?? x.doctor.email,
    all.common.search + " · " + [t.doctor, t.room].join(", "),
    t.doctor + " (A–Z)", "",
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">{t.title}</h1>
          <p className="mt-1 text-sm text-slate-500">{t.subtitle}</p>
        </div>
        <Button
          className="bg-sky-700 hover:bg-sky-800 focus-visible:ring-sky-700"
          onClick={() => setFormOpen(true)}
        >
          <Plus className="h-4 w-4" />
          {t.assign}
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <div className="flex items-center gap-3 p-4">
            <div className="rounded-xl bg-sky-100 p-2.5">
              <UsersRound className="h-5 w-5 text-sky-700" />
            </div>
            <div>
              <p className="text-xs text-slate-500">{t.onShift}</p>
              <p className="text-xl font-semibold text-slate-900">{activeAssignments.length}</p>
            </div>
          </div>
        </Card>
        <Card>
          <div className="flex items-center gap-3 p-4">
            <div className="rounded-xl bg-green-100 p-2.5">
              <CheckCircle2 className="h-5 w-5 text-green-700" />
            </div>
            <div>
              <p className="text-xs text-slate-500">{t.roomConfirmed}</p>
              <p className="text-xl font-semibold text-slate-900">{confirmedCount}</p>
            </div>
          </div>
        </Card>
        <Card>
          <div className="flex items-center gap-3 p-4">
            <div className="rounded-xl bg-amber-100 p-2.5">
              <CalendarDays className="h-5 w-5 text-amber-700" />
            </div>
            <div>
              <p className="text-xs text-slate-500">{t.upcoming}</p>
              <p className="text-xl font-semibold text-slate-900">{upcomingCount}</p>
            </div>
          </div>
        </Card>
      </div>

      <Card className="overflow-hidden">
        {list.controls}
        <Table key={list.key} className="min-w-[940px]">
          <TableHeader>
            <TableRow>
              <TableHead>{t.doctor}</TableHead>
              <TableHead>{t.room}</TableHead>
              <TableHead>{t.start}</TableHead>
              <TableHead>{t.end}</TableHead>
              <TableHead>{t.status}</TableHead>
              <TableHead>{t.roomConfirmation}</TableHead>
              <TableHead className="w-24 text-right">{t.actions}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {assignments.isLoading && (
              <TableRow>
                <TableCell colSpan={7} className="text-center text-slate-500">
                  {all.common.loading}
                </TableCell>
              </TableRow>
            )}
            {assignments.data?.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className="text-center text-slate-500">
                  {t.empty}
                </TableCell>
              </TableRow>
            )}
            {!!assignments.data?.length && !list.rows.length && (
              <TableRow><TableCell colSpan={7} className="py-8 text-center text-slate-500">{all.common.noResults}</TableCell></TableRow>
            )}
            {list.rows.map((a) => {
              const state = assignmentState(a, now);
              return (
                <TableRow key={a.id}>
                  <TableCell className="font-medium text-slate-900">
                    {a.doctor.fullName ?? a.doctor.email}
                  </TableCell>
                  <TableCell>
                    {a.room.roomNumber} — {a.room.name}
                  </TableCell>
                  <TableCell className="text-xs">{formatDateTime(a.startTime, intl)}</TableCell>
                  <TableCell className="text-xs">
                    {a.endTime ? formatDateTime(a.endTime, intl) : t.openEnded}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={state === "active" ? "success" : state === "upcoming" ? "info" : "default"}
                    >
                      {t.state[state]}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {a.roomConfirmedAt ? (
                      <div className="flex items-center gap-1.5 text-xs font-medium text-green-700">
                        <CheckCircle2 className="h-4 w-4" />
                        {formatDateTime(a.roomConfirmedAt, intl)}
                      </div>
                    ) : state === "active" ? (
                      <div className="flex items-center gap-1.5 text-xs font-medium text-amber-700">
                        <Clock3 className="h-4 w-4" />
                        {t.waitingDoctor}
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400">{t.notConfirmed}</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      {state !== "completed" && (
                        <Button
                          variant="ghost"
                          size="sm"
                          title={t.endEarly}
                          aria-label={t.endShiftOf(a.doctor.fullName ?? a.doctor.email)}
                          onClick={() => endShift.mutate(a.id)}
                          disabled={endShift.isPending}
                        >
                          <Square className="h-4 w-4" />
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={t.deleteShiftOf(a.doctor.fullName ?? a.doctor.email)}
                        onClick={() => setDeleteTarget(a)}
                      >
                        <Trash2 className="h-4 w-4 text-red-600" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Card>

      <DoctorAssignmentFormDialog open={formOpen} onOpenChange={setFormOpen} />

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={t.deleteTitle}
        description={t.deleteDescription}
        isLoading={deleteMutation.isPending}
        onConfirm={() => {
          if (!deleteTarget) return;
          deleteMutation.mutate(deleteTarget.id, { onSuccess: () => setDeleteTarget(null) });
        }}
      />
    </div>
  );
}

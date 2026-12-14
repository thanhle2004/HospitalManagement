"use client";

import {
  Activity,
  CalendarClock,
  CheckCircle2,
  CircleAlert,
  Clock3,
  DoorOpen,
  MapPin,
  Play,
  RefreshCw,
  Stethoscope,
  UserRound,
  UsersRound,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuthStore } from "@/features/auth/store";
import {
  useCompleteExam,
  useConfirmDutyRoom,
  useDoctorDutyAssignments,
  useDoctorQueue,
  useStartExam,
} from "@/features/doctor-workspace/hooks";
import type { DoctorQueueEntry } from "@/features/doctor-workspace/types";
import { useI18n } from "@/i18n/provider";
import type { Messages } from "@/i18n/messages";

type T = Messages["doctorWorkspace"];

function formatDateTime(value: string, intl: string) {
  return new Date(value).toLocaleString(intl, {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatTime(value: string, intl: string) {
  return new Date(value).toLocaleTimeString(intl, {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function waitingTime(value: string | null, now: number, t: T) {
  if (!value) return t.justCheckedIn;
  const minutes = Math.max(
    0,
    Math.floor((now - new Date(value).getTime()) / 60_000),
  );
  if (minutes < 60) return t.waitedMinutes(minutes);
  return t.waitedHours(Math.floor(minutes / 60), minutes % 60);
}

function patientCode(entry: DoctorQueueEntry, t: T) {
  return `${t.patientCodePrefix}-${entry.patient.id.slice(0, 6).toUpperCase()}`;
}

export default function DoctorWorkspacePage() {
  const user = useAuthStore((state) => state.user);
  const { t: all, intl } = useI18n();
  const t = all.doctorWorkspace;
  const dutyAssignments = useDoctorDutyAssignments();
  const confirmRoom = useConfirmDutyRoom();
  const startExam = useStartExam();
  const completeExam = useCompleteExam();

  const now = dutyAssignments.dataUpdatedAt;
  const activeAssignment = dutyAssignments.data?.find((assignment) => {
    const started = new Date(assignment.startTime).getTime() <= now;
    const notEnded =
      !assignment.endTime || new Date(assignment.endTime).getTime() > now;
    return started && notEnded;
  });
  const upcomingAssignments =
    dutyAssignments.data?.filter(
      (assignment) => new Date(assignment.startTime).getTime() > now,
    ) ?? [];
  const roomIsConfirmed = Boolean(activeAssignment?.roomConfirmedAt);
  const queue = useDoctorQueue(roomIsConfirmed);

  const currentExam = queue.data?.find((entry) => entry.status === "IN_PROGRESS");
  const waitingEntries =
    queue.data?.filter(
      (entry) => entry.status === "CHECKED_IN" || entry.status === "WAITING",
    ) ?? [];
  const nextPatient = waitingEntries.find((entry) => entry.status === "CHECKED_IN");

  if (dutyAssignments.isLoading) {
    return (
      <Card>
        <CardContent className="flex min-h-80 items-center justify-center p-6 text-sm text-slate-500">
          {t.checkingSchedule}
        </CardContent>
      </Card>
    );
  }

  if (dutyAssignments.isError) {
    return (
      <Card>
        <CardContent className="flex min-h-80 flex-col items-center justify-center gap-3 p-6 text-center">
          <CircleAlert className="h-9 w-9 text-red-600" />
          <p className="font-medium text-slate-900">{t.scheduleFailed}</p>
          <Button variant="outline" onClick={() => dutyAssignments.refetch()}>
            <RefreshCw className="h-4 w-4" />
            {all.common.retry}
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (!activeAssignment) {
    return (
      <div className="space-y-5">
        <div>
          <p className="text-sm font-medium text-sky-700">{t.area}</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-950">
            {t.hello(user?.profile?.fullName ?? user?.email ?? "")}
          </h1>
        </div>
        <Card className="overflow-hidden">
          <div className="h-1.5 bg-sky-600" />
          <CardContent className="flex min-h-72 flex-col items-center justify-center p-6 text-center">
            <div className="rounded-full bg-sky-100 p-4">
              <CalendarClock className="h-9 w-9 text-sky-700" />
            </div>
            <h2 className="mt-4 text-lg font-semibold text-slate-900">
              {t.notOnDuty}
            </h2>
            {upcomingAssignments[0] ? (
              <div className="mt-3 rounded-xl bg-slate-50 px-5 py-4 text-sm text-slate-600">
                <p className="font-medium text-slate-900">
                  {t.nextShift(upcomingAssignments[0].room.roomNumber)}
                </p>
                <p className="mt-1">{formatDateTime(upcomingAssignments[0].startTime, intl)}</p>
              </div>
            ) : (
              <p className="mt-2 max-w-md text-sm text-slate-500">
                {t.noAssignment}
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!roomIsConfirmed) {
    return (
      <div className="mx-auto max-w-3xl space-y-5">
        <div>
          <p className="text-sm font-medium text-sky-700">{t.confirmShift}</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-950">
            {t.greeting(user?.profile?.fullName ?? user?.email ?? "")}
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            {t.checkSign}
          </p>
        </div>

        <Card className="overflow-hidden border-sky-200 shadow-md">
          <div className="bg-sky-700 px-5 py-4 text-white sm:px-7">
            <div className="flex items-center gap-2 text-sm font-medium text-sky-100">
              <MapPin className="h-4 w-4" />
              {t.assignedRoom}
            </div>
            <p className="mt-2 text-3xl font-bold sm:text-4xl">
              {t.room(activeAssignment.room.roomNumber)}
            </p>
            <p className="mt-1 text-sm text-sky-100">{activeAssignment.room.name}</p>
          </div>
          <CardContent className="space-y-5 p-5 sm:p-7">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl bg-slate-50 p-4">
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  {t.shiftStart}
                </p>
                <p className="mt-1 font-semibold text-slate-900">
                  {formatDateTime(activeAssignment.startTime, intl)}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 p-4">
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  {t.expectedEnd}
                </p>
                <p className="mt-1 font-semibold text-slate-900">
                  {activeAssignment.endTime
                    ? formatDateTime(activeAssignment.endTime, intl)
                    : t.notSet}
                </p>
              </div>
            </div>

            <div className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              <CircleAlert className="mt-0.5 h-5 w-5 shrink-0" />
              <p>
                {t.confirmBefore}
                <strong> {activeAssignment.room.roomNumber}</strong>{t.confirmAfter}
              </p>
            </div>

            <Button
              size="lg"
              className="w-full bg-sky-700 hover:bg-sky-800 focus-visible:ring-sky-700"
              isLoading={confirmRoom.isPending}
              onClick={() => confirmRoom.mutate(activeAssignment.id)}
            >
              <CheckCircle2 className="h-5 w-5" />
              {t.confirmButton(activeAssignment.room.roomNumber)}
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-950">
              {t.room(activeAssignment.room.roomNumber)}
            </h1>
            <Badge variant="success">{t.presenceConfirmed}</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            {t.shiftStartedAt(activeAssignment.room.name, formatTime(activeAssignment.startTime, intl))}
          </p>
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
            <div className="rounded-xl bg-sky-100 p-2.5">
              <DoorOpen className="h-5 w-5 text-sky-700" />
            </div>
            <div>
              <p className="text-xs text-slate-500">{t.dutyRoom}</p>
              <p className="font-semibold text-slate-900">
                {activeAssignment.room.roomNumber}
              </p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <div className="rounded-xl bg-amber-100 p-2.5">
              <UsersRound className="h-5 w-5 text-amber-700" />
            </div>
            <div>
              <p className="text-xs text-slate-500">{t.waiting}</p>
              <p className="font-semibold text-slate-900">{t.patients(waitingEntries.length)}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <div className="rounded-xl bg-green-100 p-2.5">
              <Activity className="h-5 w-5 text-green-700" />
            </div>
            <div>
              <p className="text-xs text-slate-500">{t.status}</p>
              <p className="font-semibold text-slate-900">
                {currentExam ? t.examining : t.ready}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {queue.isError && (
        <Card>
          <CardContent className="flex items-center justify-between gap-4 p-5">
            <div className="flex items-center gap-3 text-sm text-red-700">
              <CircleAlert className="h-5 w-5" />
              {t.queueFailed}
            </div>
            <Button variant="outline" size="sm" onClick={() => queue.refetch()}>
              {all.common.retry}
            </Button>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(340px,0.9fr)]">
        <Card className="overflow-hidden border-sky-200">
          <CardHeader className="border-b border-slate-100 bg-sky-50 p-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-sky-700">
                  {currentExam ? t.examining : t.nextPatient}
                </p>
                <CardTitle className="mt-1 text-lg">
                  {currentExam?.patient.fullName ?? nextPatient?.patient.fullName ?? t.noPatient}
                </CardTitle>
              </div>
              <div className="rounded-full bg-white p-3 shadow-sm">
                <Stethoscope className="h-6 w-6 text-sky-700" />
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-5">
            {queue.isLoading ? (
              <p className="py-10 text-center text-sm text-slate-500">{t.loadingQueue}</p>
            ) : currentExam || nextPatient ? (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl bg-slate-50 p-4">
                    <p className="text-xs text-slate-500">{t.patientCode}</p>
                    <p className="mt-1 font-semibold text-slate-900">
                      {patientCode(currentExam ?? nextPatient!, t)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-4">
                    <p className="text-xs text-slate-500">{t.serviceRoom}</p>
                    <p className="mt-1 font-semibold text-slate-900">
                      {(currentExam ?? nextPatient)?.roomType.name}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-4">
                    <p className="text-xs text-slate-500">{t.phone}</p>
                    <p className="mt-1 font-semibold text-slate-900">
                      {(currentExam ?? nextPatient)?.patient.phone}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-4">
                    <p className="text-xs text-slate-500">{t.waitTime}</p>
                    <p className="mt-1 font-semibold text-slate-900">
                      {waitingTime(
                        (currentExam ?? nextPatient)?.checkedInAt ?? null,
                        queue.dataUpdatedAt || now,
                        t,
                      )}
                    </p>
                  </div>
                </div>

                {currentExam ? (
                  <Button
                    size="lg"
                    className="mt-5 w-full bg-green-700 hover:bg-green-800 focus-visible:ring-green-700"
                    isLoading={completeExam.isPending}
                    onClick={() => completeExam.mutate(currentExam.visitAssignmentId)}
                  >
                    <CheckCircle2 className="h-5 w-5" />
                    {t.completeExam}
                  </Button>
                ) : (
                  <Button
                    size="lg"
                    className="mt-5 w-full bg-sky-700 hover:bg-sky-800 focus-visible:ring-sky-700"
                    isLoading={startExam.isPending}
                    onClick={() => nextPatient && startExam.mutate(nextPatient.visitAssignmentId)}
                  >
                    <Play className="h-5 w-5" />
                    {t.startExam}
                  </Button>
                )}
              </>
            ) : (
              <div className="flex min-h-52 flex-col items-center justify-center text-center">
                <UserRound className="h-9 w-9 text-slate-300" />
                <p className="mt-3 font-medium text-slate-800">{t.noWaiting}</p>
                <p className="mt-1 text-sm text-slate-500">{t.noWaitingHint}</p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="overflow-hidden">
          <CardHeader className="flex-row items-center justify-between border-b border-slate-100 p-5">
            <div>
              <CardTitle className="text-base">{t.roomQueue}</CardTitle>
              <p className="mt-1 text-xs text-slate-500">{t.autoRefresh}</p>
            </div>
            <Badge variant="info">{t.waitingCount(waitingEntries.length)}</Badge>
          </CardHeader>
          <CardContent className="max-h-[520px] divide-y divide-slate-100 overflow-y-auto p-0">
            {waitingEntries.length === 0 && (
              <p className="p-8 text-center text-sm text-slate-500">{t.emptyQueue}</p>
            )}
            {waitingEntries.map((entry, index) => (
              <div key={entry.queueEntryId} className="flex items-center gap-3 p-4">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sky-100 text-sm font-bold text-sky-800">
                  {index + 1}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-slate-900">{entry.patient.fullName}</p>
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                    <Clock3 className="h-3.5 w-3.5" />
                    {waitingTime(entry.checkedInAt, queue.dataUpdatedAt || now, t)}
                  </p>
                </div>
                <Badge variant={entry.status === "CHECKED_IN" ? "info" : "default"}>
                  {entry.status === "CHECKED_IN" ? t.ready : t.waiting}
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

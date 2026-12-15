"use client";
import { useStaffSearch } from "@/components/layout/staff-search";
import { useTableFilter } from "@/components/ui/use-table-filter";

import { useState } from "react";
import { Plus, Lock, Unlock } from "lucide-react";
import { useDoctors, useLockDoctor, useUnlockDoctor } from "@/features/doctors/hooks";
import { DoctorFormDialog } from "@/features/doctors/components/doctor-form-dialog";
import type { StaffUser } from "@/features/auth/types";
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

const STATUS_BADGE: Record<StaffUser["status"], "success" | "destructive" | "default"> = {
  ACTIVE: "success",
  LOCKED: "destructive",
  INACTIVE: "default",
};

export default function DoctorsPage() {
  const selection = useStaffSearch("doctors");
  return <DoctorsList key={selection?.revision ?? 0} initialSearch={selection?.term ?? ""} />;
}

function DoctorsList({ initialSearch }: { initialSearch: string }) {
  const doctors = useDoctors();
  const lockMutation = useLockDoctor();
  const unlockMutation = useUnlockDoctor();
  const { t: all, intl } = useI18n();
  const t = all.doctors;

  const [formOpen, setFormOpen] = useState(false);
  const [lockTarget, setLockTarget] = useState<StaffUser | null>(null);

  const list = useTableFilter(
    doctors.data, (x) => [x.profile?.fullName, x.email, x.profile?.phone].join(" "),
    (x) => x.profile?.fullName ?? x.email,
    all.common.search + " · " + [t.fullName, t.email, t.phone].join(", "),
    t.fullName + " (A–Z)", "", undefined, initialSearch,
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">{t.title}</h1>
          <p className="text-sm text-slate-500">{t.subtitle}</p>
        </div>
        <Button onClick={() => setFormOpen(true)}>
          <Plus className="h-4 w-4" />
          {t.createAccount}
        </Button>
      </div>

      <Card className="overflow-hidden">
        {list.controls}
        <Table key={list.key}>
          <TableHeader>
            <TableRow>
              <TableHead>{t.fullName}</TableHead>
              <TableHead>{t.email}</TableHead>
              <TableHead>{t.phone}</TableHead>
              <TableHead>{t.status}</TableHead>
              <TableHead>{t.lastLogin}</TableHead>
              <TableHead className="w-20 text-right">{t.actions}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {doctors.isLoading && (
              <TableRow>
                <TableCell colSpan={6} className="text-center text-slate-500">
                  {all.common.loading}
                </TableCell>
              </TableRow>
            )}
            {doctors.data?.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="text-center text-slate-500">
                  {t.empty}
                </TableCell>
              </TableRow>
            )}
            {!!doctors.data?.length && !list.rows.length && (
              <TableRow><TableCell colSpan={6} className="py-8 text-center text-slate-500">{all.common.noResults}</TableCell></TableRow>
            )}
            {list.rows.map((doctor) => (
              <TableRow key={doctor.id}>
                <TableCell className="font-medium text-slate-900">
                  {doctor.profile?.fullName ?? "—"}
                </TableCell>
                <TableCell>{doctor.email}</TableCell>
                <TableCell>{doctor.profile?.phone ?? "—"}</TableCell>
                <TableCell>
                  <Badge variant={STATUS_BADGE[doctor.status]}>{t.statusLabels[doctor.status]}</Badge>
                </TableCell>
                <TableCell className="text-xs text-slate-500">
                  {doctor.lastLoginAt
                    ? new Date(doctor.lastLoginAt).toLocaleString(intl)
                    : t.neverSignedIn}
                </TableCell>
                <TableCell>
                  <div className="flex justify-end">
                    {doctor.status === "LOCKED" ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        title={t.unlock}
                        aria-label={t.unlock}
                        onClick={() => unlockMutation.mutate(doctor.id)}
                        disabled={unlockMutation.isPending}
                      >
                        <Unlock className="h-4 w-4 text-green-600" />
                      </Button>
                    ) : (
                      <Button variant="ghost" size="sm" title={t.lock} aria-label={t.lock} onClick={() => setLockTarget(doctor)}>
                        <Lock className="h-4 w-4 text-red-600" />
                      </Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>

      <DoctorFormDialog open={formOpen} onOpenChange={setFormOpen} />

      <ConfirmDialog
        open={!!lockTarget}
        onOpenChange={(open) => !open && setLockTarget(null)}
        title={t.lockTitle}
        description={t.lockDescription(lockTarget?.profile?.fullName ?? lockTarget?.email ?? "")}
        isLoading={lockMutation.isPending}
        onConfirm={() => {
          if (!lockTarget) return;
          lockMutation.mutate(lockTarget.id, { onSuccess: () => setLockTarget(null) });
        }}
      />
    </div>
  );
}

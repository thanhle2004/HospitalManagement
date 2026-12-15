"use client";
import { useTableFilter } from "@/components/ui/use-table-filter";

import { useState } from "react";
import { Plus, Pencil, Trash2 } from "lucide-react";
import { usePatientTypes, useDeletePatientType } from "@/features/patient-types/hooks";
import { PatientTypeFormDialog } from "@/features/patient-types/components/patient-type-form-dialog";
import type { PatientType } from "@/features/patient-types/types";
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
import { useT } from "@/i18n/provider";

export default function PatientTypesPage() {
  const patientTypes = usePatientTypes();
  const deleteMutation = useDeletePatientType();
  const all = useT();
  const t = all.catalog.patientTypes;

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<PatientType | undefined>();
  const [deleteTarget, setDeleteTarget] = useState<PatientType | null>(null);

  const openCreate = () => {
    setEditing(undefined);
    setFormOpen(true);
  };
  const openEdit = (patientType: PatientType) => {
    setEditing(patientType);
    setFormOpen(true);
  };

  const list = useTableFilter(
    patientTypes.data, (x) => [x.code, x.name, x.description].join(" "),
    (x) => x.name,
    all.common.search + " · " + [t.code, t.name, t.description].join(", "),
    t.name + " (A–Z)", "",
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">{t.title}</h1>
          <p className="text-sm text-slate-500">{t.subtitle}</p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" />
          {all.common.createNew}
        </Button>
      </div>

      <Card className="overflow-hidden">
        {list.controls}
        <Table key={list.key}>
          <TableHeader>
            <TableRow>
              <TableHead>{t.code}</TableHead>
              <TableHead>{t.name}</TableHead>
              <TableHead>{t.description}</TableHead>
              <TableHead className="w-24 text-right">{all.common.actions}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {patientTypes.isLoading && (
              <TableRow>
                <TableCell colSpan={4} className="text-center text-slate-500">
                  {all.common.loading}
                </TableCell>
              </TableRow>
            )}
            {patientTypes.data?.length === 0 && (
              <TableRow>
                <TableCell colSpan={4} className="text-center text-slate-500">
                  {t.empty}
                </TableCell>
              </TableRow>
            )}
            {!!patientTypes.data?.length && !list.rows.length && (
              <TableRow><TableCell colSpan={4} className="py-8 text-center text-slate-500">{all.common.noResults}</TableCell></TableRow>
            )}
            {list.rows.map((pt) => (
              <TableRow key={pt.id}>
                <TableCell>
                  <Badge variant={pt.code === "STANDARD" ? "info" : "default"}>{pt.code}</Badge>
                </TableCell>
                <TableCell className="font-medium text-slate-900">{pt.name}</TableCell>
                <TableCell>{pt.description ?? "—"}</TableCell>
                <TableCell>
                  <div className="flex justify-end gap-1">
                    <Button variant="ghost" size="sm" aria-label={all.common.editItem} title={all.common.editItem} onClick={() => openEdit(pt)}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="sm" aria-label={all.common.deleteItem} title={all.common.deleteItem} onClick={() => setDeleteTarget(pt)}>
                      <Trash2 className="h-4 w-4 text-red-600" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>

      <PatientTypeFormDialog open={formOpen} onOpenChange={setFormOpen} patientType={editing} />

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={t.deleteTitle}
        description={t.deleteDescription(deleteTarget?.name ?? "")}
        isLoading={deleteMutation.isPending}
        onConfirm={() => {
          if (!deleteTarget) return;
          deleteMutation.mutate(deleteTarget.id, { onSuccess: () => setDeleteTarget(null) });
        }}
      />
    </div>
  );
}

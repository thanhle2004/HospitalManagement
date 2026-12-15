"use client";
import { useTableFilter } from "@/components/ui/use-table-filter";

import { useState } from "react";
import { Plus, Pencil, Trash2 } from "lucide-react";
import { useRoomTypes, useDeleteRoomType } from "@/features/room-types/hooks";
import { RoomTypeFormDialog } from "@/features/room-types/components/room-type-form-dialog";
import type { RoomType } from "@/features/room-types/types";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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

export default function RoomTypesPage() {
  const roomTypes = useRoomTypes();
  const deleteMutation = useDeleteRoomType();
  const all = useT();
  const t = all.catalog.roomTypes;

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<RoomType | undefined>();
  const [deleteTarget, setDeleteTarget] = useState<RoomType | null>(null);

  const openCreate = () => {
    setEditing(undefined);
    setFormOpen(true);
  };
  const openEdit = (roomType: RoomType) => {
    setEditing(roomType);
    setFormOpen(true);
  };

  const list = useTableFilter(
    roomTypes.data, (x) => [x.name, x.description].join(" "),
    (x) => x.name,
    all.common.search + " · " + [t.name, t.description].join(", "),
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
              <TableHead>{t.name}</TableHead>
              <TableHead>{t.description}</TableHead>
              <TableHead>{t.avgTime}</TableHead>
              <TableHead className="w-24 text-right">{all.common.actions}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {roomTypes.isLoading && (
              <TableRow>
                <TableCell colSpan={4} className="text-center text-slate-500">
                  {all.common.loading}
                </TableCell>
              </TableRow>
            )}
            {roomTypes.data?.length === 0 && (
              <TableRow>
                <TableCell colSpan={4} className="text-center text-slate-500">
                  {t.empty}
                </TableCell>
              </TableRow>
            )}
            {!!roomTypes.data?.length && !list.rows.length && (
              <TableRow><TableCell colSpan={4} className="py-8 text-center text-slate-500">{all.common.noResults}</TableCell></TableRow>
            )}
            {list.rows.map((rt) => (
              <TableRow key={rt.id}>
                <TableCell className="font-medium text-slate-900">{rt.name}</TableCell>
                <TableCell>{rt.description ?? "—"}</TableCell>
                <TableCell>{t.seconds(rt.avgProcessTime)}</TableCell>
                <TableCell>
                  <div className="flex justify-end gap-1">
                    <Button variant="ghost" size="sm" aria-label={all.common.editItem} title={all.common.editItem} onClick={() => openEdit(rt)}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="sm" aria-label={all.common.deleteItem} title={all.common.deleteItem} onClick={() => setDeleteTarget(rt)}>
                      <Trash2 className="h-4 w-4 text-red-600" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>

      <RoomTypeFormDialog open={formOpen} onOpenChange={setFormOpen} roomType={editing} />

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

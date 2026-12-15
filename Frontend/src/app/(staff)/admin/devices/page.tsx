"use client";
import { useTableFilter } from "@/components/ui/use-table-filter";

import { useState } from "react";
import { Plus, Pencil, KeyRound } from "lucide-react";
import { useDevices, useUpdateDeviceStatus, useRegenerateDeviceSecret } from "@/features/devices/hooks";
import { DeviceFormDialog } from "@/features/devices/components/device-form-dialog";
import { DeviceSecretDialog } from "@/features/devices/components/device-secret-dialog";
import type { Device, DeviceStatus, DeviceWithSecret } from "@/features/devices/types";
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

export default function DevicesPage() {
  const devices = useDevices();
  const updateStatus = useUpdateDeviceStatus();
  const regenerateSecret = useRegenerateDeviceSecret();
  const { t: all, intl } = useI18n();
  const t = all.facilities.devices;

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Device | undefined>();
  const [secretResult, setSecretResult] = useState<DeviceWithSecret | null>(null);
  const [regenerateTarget, setRegenerateTarget] = useState<Device | null>(null);

  const openCreate = () => {
    setEditing(undefined);
    setFormOpen(true);
  };
  const openEdit = (device: Device) => {
    setEditing(device);
    setFormOpen(true);
  };

  const list = useTableFilter(
    devices.data, (x) => [x.code, x.name, x.room.roomNumber, x.room.name].join(" "),
    (x) => x.name,
    all.common.search + " · " + [t.code, t.name, t.room].join(", "),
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
          {t.register}
        </Button>
      </div>

      <Card className="overflow-hidden">
        {list.controls}
        <Table key={list.key}>
          <TableHeader>
            <TableRow>
              <TableHead>{t.code}</TableHead>
              <TableHead>{t.name}</TableHead>
              <TableHead>{t.room}</TableHead>
              <TableHead>{t.status}</TableHead>
              <TableHead>{t.lastHeartbeat}</TableHead>
              <TableHead className="w-32 text-right">{all.common.actions}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {devices.isLoading && (
              <TableRow>
                <TableCell colSpan={6} className="text-center text-slate-500">
                  {all.common.loading}
                </TableCell>
              </TableRow>
            )}
            {devices.data?.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="text-center text-slate-500">
                  {t.empty}
                </TableCell>
              </TableRow>
            )}
            {!!devices.data?.length && !list.rows.length && (
              <TableRow><TableCell colSpan={6} className="py-8 text-center text-slate-500">{all.common.noResults}</TableCell></TableRow>
            )}
            {list.rows.map((device) => (
              <TableRow key={device.id}>
                <TableCell className="font-medium text-slate-900">{device.code}</TableCell>
                <TableCell>{device.name}</TableCell>
                <TableCell>
                  {device.room.roomNumber} — {device.room.name}
                </TableCell>
                <TableCell>
                  <button
                    type="button"
                    aria-label={t.toggleStatus(device.code)}
                    onClick={() =>
                      updateStatus.mutate({
                        id: device.id,
                        status: (device.status === "ACTIVE" ? "INACTIVE" : "ACTIVE") as DeviceStatus,
                      })
                    }
                    disabled={updateStatus.isPending}
                  >
                    <Badge variant={device.status === "ACTIVE" ? "success" : "default"}>
                      {device.status === "ACTIVE" ? t.active : t.disabled}
                    </Badge>
                  </button>
                </TableCell>
                <TableCell className="text-xs text-slate-500">
                  {device.lastHeartbeatAt
                    ? new Date(device.lastHeartbeatAt).toLocaleString(intl)
                    : t.neverConnected}
                </TableCell>
                <TableCell>
                  <div className="flex justify-end gap-1">
                    <Button variant="ghost" size="sm" aria-label={t.issueSecret} title={t.issueSecret} onClick={() => setRegenerateTarget(device)}>
                      <KeyRound className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="sm" aria-label={all.common.editItem} title={all.common.editItem} onClick={() => openEdit(device)}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>

      <DeviceFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        device={editing}
        onCreated={(created) => setSecretResult(created)}
      />

      {secretResult && (
        <DeviceSecretDialog
          open={!!secretResult}
          onOpenChange={(open) => !open && setSecretResult(null)}
          deviceCode={secretResult.code}
          secret={secretResult.secret}
        />
      )}

      <ConfirmDialog
        open={!!regenerateTarget}
        onOpenChange={(open) => !open && setRegenerateTarget(null)}
        variant="default"
        confirmLabel={t.issueSecret}
        title={t.issueSecretTitle}
        description={t.issueSecretDescription(regenerateTarget?.code ?? "")}
        isLoading={regenerateSecret.isPending}
        onConfirm={() => {
          if (!regenerateTarget) return;
          regenerateSecret.mutate(regenerateTarget.id, {
            onSuccess: (result) => {
              setRegenerateTarget(null);
              setSecretResult(result);
            },
          });
        }}
      />
    </div>
  );
}

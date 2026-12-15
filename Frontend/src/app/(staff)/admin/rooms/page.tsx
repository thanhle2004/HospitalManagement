"use client";
import { useStaffSearch } from "@/components/layout/staff-search";
import { useTableFilter } from "@/components/ui/use-table-filter";

import { useState } from "react";
import { Plus, Pencil } from "lucide-react";
import { useRooms, useUpdateRoomStatus } from "@/features/rooms/hooks";
import { RoomFormDialog } from "@/features/rooms/components/room-form-dialog";
import type { Room, RoomStatus } from "@/features/rooms/types";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useT } from "@/i18n/provider";

const STATUS_OPTIONS: RoomStatus[] = ["ACTIVE", "INACTIVE", "MAINTENANCE"];

const STATUS_BADGE: Record<RoomStatus, "success" | "default" | "warning"> = {
  ACTIVE: "success",
  INACTIVE: "default",
  MAINTENANCE: "warning",
};


export default function RoomsPage() {
  const selection = useStaffSearch("rooms");
  return <RoomsList key={selection?.revision ?? 0} initialSearch={selection?.term ?? ""} />;
}

function RoomsList({ initialSearch }: { initialSearch: string }) {
  const rooms = useRooms();
  const updateStatus = useUpdateRoomStatus();
  const all = useT();
  const t = all.facilities.rooms;

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Room | undefined>();

  const openCreate = () => {
    setEditing(undefined);
    setFormOpen(true);
  };
  const openEdit = (room: Room) => {
    setEditing(room);
    setFormOpen(true);
  };

  const list = useTableFilter(
    rooms.data, (x) => [x.roomNumber, x.name, x.roomType.name].join(" "),
    (x) => x.roomNumber,
    all.common.search + " · " + [t.roomNumber, t.roomName, t.roomType].join(", "),
    t.roomNumber + " (A–Z)", "", undefined, initialSearch,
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
              <TableHead>{t.roomNumber}</TableHead>
              <TableHead>{t.roomName}</TableHead>
              <TableHead>{t.roomType}</TableHead>
              <TableHead>{t.avgTime}</TableHead>
              <TableHead>{t.status}</TableHead>
              <TableHead className="w-40 text-right">{all.common.actions}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rooms.isLoading && (
              <TableRow>
                <TableCell colSpan={6} className="text-center text-slate-500">
                  {all.common.loading}
                </TableCell>
              </TableRow>
            )}
            {rooms.data?.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="text-center text-slate-500">
                  {t.empty}
                </TableCell>
              </TableRow>
            )}
            {!!rooms.data?.length && !list.rows.length && (
              <TableRow><TableCell colSpan={6} className="py-8 text-center text-slate-500">{all.common.noResults}</TableCell></TableRow>
            )}
            {list.rows.map((room) => (
              <TableRow key={room.id}>
                <TableCell className="font-medium text-slate-900">{room.roomNumber}</TableCell>
                <TableCell>{room.name}</TableCell>
                <TableCell>{room.roomType.name}</TableCell>
                <TableCell>
                  {room.avgProcessTime !== null
                    ? t.overrideTime(room.avgProcessTime)
                    : t.inheritedTime(room.roomType.avgProcessTime)}
                </TableCell>
                <TableCell>
                  <Badge variant={STATUS_BADGE[room.status]}>{t.statusLabels[room.status]}</Badge>
                </TableCell>
                <TableCell>
                  <div className="flex items-center justify-end gap-2">
                    <select
                      aria-label={t.changeStatus(room.roomNumber)}
                      className="h-8 rounded-md border border-slate-300 bg-white px-2 text-xs"
                      value={room.status}
                      disabled={updateStatus.isPending}
                      onChange={(e) =>
                        updateStatus.mutate({ id: room.id, status: e.target.value as RoomStatus })
                      }
                    >
                      {STATUS_OPTIONS.map((s) => (
                        <option key={s} value={s}>
                          {t.statusLabels[s]}
                        </option>
                      ))}
                    </select>
                    <Button variant="ghost" size="sm" aria-label={all.common.editItem} title={all.common.editItem} onClick={() => openEdit(room)}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>

      <RoomFormDialog open={formOpen} onOpenChange={setFormOpen} room={editing} />
    </div>
  );
}

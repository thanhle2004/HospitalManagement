"use client";

import { useEffect, useMemo } from "react";
import { useT } from "@/i18n/provider";
import type { Messages } from "@/i18n/messages";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { useCreateRoom, useUpdateRoom } from "../hooks";
import { useRoomTypes } from "@/features/room-types/hooks";
import type { Room } from "../types";

function buildSchema(t: Messages["facilities"]["rooms"]) {
  return z.object({
    roomNumber: z.string().min(1, t.roomNumberRequired),
    name: z.string().min(1, t.roomNameRequired),
    sortOrder: z.coerce.number().int(),
    roomTypeId: z.coerce.number().int().positive(t.roomTypeRequired),
    avgProcessTime: z.coerce
      .number()
      .int()
      .positive(t.positiveSeconds)
      .nullable(),
  });
}
type FormValues = z.infer<ReturnType<typeof buildSchema>>;

interface RoomFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  room?: Room;
}

export function RoomFormDialog({ open, onOpenChange, room }: RoomFormDialogProps) {
  const isEditing = !!room;
  const roomTypes = useRoomTypes();
  const createMutation = useCreateRoom();
  const updateMutation = useUpdateRoom();
  const isPending = createMutation.isPending || updateMutation.isPending;
  const all = useT();
  const t = all.facilities.rooms;
  const schema = useMemo(() => buildSchema(t), [t]);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  useEffect(() => {
    if (open) {
      reset({
        roomNumber: room?.roomNumber ?? "",
        name: room?.name ?? "",
        sortOrder: room?.sortOrder ?? 0,
        roomTypeId: room?.roomType.id ?? undefined,
        avgProcessTime: room?.avgProcessTime ?? null,
      });
    }
  }, [open, room, reset]);

  const onSubmit = (values: FormValues) => {
    const action = isEditing
      ? updateMutation.mutateAsync({ id: room.id, payload: values })
      : createMutation.mutateAsync(values);

    action.then(() => onOpenChange(false)).catch(() => {});
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={isEditing ? t.editTitle : t.createTitle}>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="roomNumber">{t.roomNumber}</Label>
            <Input id="roomNumber" placeholder={t.roomNumberPlaceholder} {...register("roomNumber")} />
            {errors.roomNumber && (
              <p className="text-xs text-red-600">{errors.roomNumber.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="name">{t.roomName}</Label>
            <Input id="name" {...register("name")} />
            {errors.name && <p className="text-xs text-red-600">{errors.name.message}</p>}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="roomTypeId">{t.roomType}</Label>
            <Select id="roomTypeId" {...register("roomTypeId")} disabled={roomTypes.isLoading}>
              <option value="">{t.selectRoomType}</option>
              {roomTypes.data?.map((rt) => (
                <option key={rt.id} value={rt.id}>
                  {rt.name}
                </option>
              ))}
            </Select>
            {errors.roomTypeId && (
              <p className="text-xs text-red-600">{errors.roomTypeId.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="sortOrder">{t.sortOrder}</Label>
            <Input id="sortOrder" type="number" {...register("sortOrder")} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="avgProcessTime">{t.overrideLabel}</Label>
            <Input
              id="avgProcessTime"
              type="number"
              min={1}
              placeholder={t.overridePlaceholder}
              {...register("avgProcessTime", {
                setValueAs: (value) => (value === "" ? null : Number(value)),
              })}
            />
            {errors.avgProcessTime && (
              <p className="text-xs text-red-600">{errors.avgProcessTime.message}</p>
            )}
          </div>

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {all.common.cancel}
            </Button>
            <Button type="submit" isLoading={isPending}>
              {isEditing ? all.common.saveChanges : all.common.createNew}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

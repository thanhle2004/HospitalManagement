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
import { Textarea } from "@/components/ui/textarea";
import { useCreateRoomType, useUpdateRoomType } from "../hooks";
import type { RoomType } from "../types";

function buildSchema(t: Messages) {
  return z.object({
    name: z.string().min(1, t.common.nameRequired),
    description: z.string().optional(),
    avgProcessTime: z.coerce.number().int().positive(t.catalog.roomTypes.positiveSeconds),
  });
}
type FormValues = z.infer<ReturnType<typeof buildSchema>>;

interface RoomTypeFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Có giá trị = đang sửa; undefined = đang tạo mới */
  roomType?: RoomType;
}

export function RoomTypeFormDialog({ open, onOpenChange, roomType }: RoomTypeFormDialogProps) {
  const isEditing = !!roomType;
  const createMutation = useCreateRoomType();
  const updateMutation = useUpdateRoomType();
  const isPending = createMutation.isPending || updateMutation.isPending;
  const all = useT();
  const t = all.catalog.roomTypes;
  const schema = useMemo(() => buildSchema(all), [all]);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  useEffect(() => {
    if (open) {
      reset({
        name: roomType?.name ?? "",
        description: roomType?.description ?? "",
        avgProcessTime: roomType?.avgProcessTime ?? undefined,
      });
    }
  }, [open, roomType, reset]);

  const onSubmit = (values: FormValues) => {
    const action = isEditing
      ? updateMutation.mutateAsync({ id: roomType.id, payload: values })
      : createMutation.mutateAsync(values);

    action.then(() => onOpenChange(false)).catch(() => {});
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={isEditing ? t.editTitle : t.createTitle}
        description={t.formHint}
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="name">{t.nameLabel}</Label>
            <Input id="name" {...register("name")} />
            {errors.name && <p className="text-xs text-red-600">{errors.name.message}</p>}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="avgProcessTime">{t.avgTimeLabel}</Label>
            <Input id="avgProcessTime" type="number" min={1} {...register("avgProcessTime")} />
            {errors.avgProcessTime && (
              <p className="text-xs text-red-600">{errors.avgProcessTime.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="description">{all.common.descriptionOptional}</Label>
            <Textarea id="description" {...register("description")} />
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

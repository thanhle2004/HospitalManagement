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
import { useCreateDoctorAssignment } from "../hooks";
import { useDoctors } from "@/features/doctors/hooks";
import { useRooms } from "@/features/rooms/hooks";

function buildSchema(t: Messages["assignments"]["form"]) {
  return z
    .object({
      doctorId: z.string().min(1, t.doctorRequired),
      roomId: z.coerce.number().int().positive(t.roomRequired),
      startTime: z.string().min(1, t.startRequired),
      endTime: z.string().optional(),
    })
    .refine((data) => !data.endTime || data.endTime > data.startTime, {
      message: t.endAfterStart,
      path: ["endTime"],
    });
}
type FormValues = z.infer<ReturnType<typeof buildSchema>>;

interface DoctorAssignmentFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function toLocalDateTimeInput(date: Date) {
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

export function DoctorAssignmentFormDialog({ open, onOpenChange }: DoctorAssignmentFormDialogProps) {
  const doctors = useDoctors();
  const rooms = useRooms();
  const createMutation = useCreateDoctorAssignment();
  const all = useT();
  const t = all.assignments.form;
  const schema = useMemo(() => buildSchema(t), [t]);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  useEffect(() => {
    if (open) {
      const start = new Date();
      start.setSeconds(0, 0);
      const end = new Date(start.getTime() + 8 * 60 * 60 * 1_000);
      reset({
        doctorId: "",
        roomId: undefined,
        startTime: toLocalDateTimeInput(start),
        endTime: toLocalDateTimeInput(end),
      });
    }
  }, [open, reset]);

  const onSubmit = (values: FormValues) => {
    createMutation
      .mutateAsync({
        doctorId: values.doctorId,
        roomId: values.roomId,
        startTime: new Date(values.startTime).toISOString(),
        endTime: values.endTime ? new Date(values.endTime).toISOString() : undefined,
      })
      .then(() => onOpenChange(false))
      .catch(() => {});
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={t.title}
        description={t.description}
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="doctorId">{t.doctor}</Label>
            <Select id="doctorId" {...register("doctorId")} disabled={doctors.isLoading}>
              <option value="">{t.selectDoctor}</option>
              {doctors.data?.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.profile?.fullName ?? d.email}
                </option>
              ))}
            </Select>
            {errors.doctorId && <p className="text-xs text-red-600">{errors.doctorId.message}</p>}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="roomId">{t.room}</Label>
            <Select id="roomId" {...register("roomId")} disabled={rooms.isLoading}>
              <option value="">{t.selectRoom}</option>
              {rooms.data?.filter((r) => r.status === "ACTIVE").map((r) => (
                <option key={r.id} value={r.id}>
                  {r.roomNumber} — {r.name}
                </option>
              ))}
            </Select>
            {errors.roomId && <p className="text-xs text-red-600">{errors.roomId.message}</p>}
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="startTime">{t.start}</Label>
              <Input id="startTime" type="datetime-local" {...register("startTime")} />
              {errors.startTime && (
                <p className="text-xs text-red-600">{errors.startTime.message}</p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="endTime">{t.endOptional}</Label>
              <Input id="endTime" type="datetime-local" {...register("endTime")} />
              {errors.endTime && <p className="text-xs text-red-600">{errors.endTime.message}</p>}
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {all.common.cancel}
            </Button>
            <Button
              type="submit"
              className="bg-sky-700 hover:bg-sky-800 focus-visible:ring-sky-700"
              isLoading={createMutation.isPending}
            >
              {t.submit}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

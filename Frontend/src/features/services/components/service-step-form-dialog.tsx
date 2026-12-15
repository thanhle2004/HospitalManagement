"use client";

import { useEffect, useMemo } from "react";
import { useT } from "@/i18n/provider";
import type { Messages } from "@/i18n/messages";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { useRoomTypes } from "@/features/room-types/hooks";
import { useCreateServiceStep, useUpdateServiceStep } from "../hooks";
import type { ServiceStep } from "../types";

function buildStepSchema(t: Messages["services"]["stepForm"]) {
  return z.object({
    code: z
      .string()
      .trim()
      .min(1, t.codeRequired)
      .regex(/^[A-Za-z0-9_-]+$/, t.codeFormat),
    roomTypeId: z.coerce.number().int().positive(t.roomTypeRequired),
    displayOrder: z.coerce.number().int().min(1, t.orderMin),
    isOptional: z.boolean(),
  });
}

type StepFormValues = z.infer<ReturnType<typeof buildStepSchema>>;

interface ServiceStepFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  serviceId: number;
  step?: ServiceStep;
  suggestedOrder: number;
}

export function ServiceStepFormDialog({
  open,
  onOpenChange,
  serviceId,
  step,
  suggestedOrder,
}: ServiceStepFormDialogProps) {
  const roomTypes = useRoomTypes();
  const createMutation = useCreateServiceStep();
  const updateMutation = useUpdateServiceStep();
  const isEditing = !!step;
  const isPending = createMutation.isPending || updateMutation.isPending;
  const all = useT();
  const t = all.services.stepForm;
  const stepSchema = useMemo(() => buildStepSchema(t), [t]);

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<StepFormValues>({
    resolver: zodResolver(stepSchema),
    defaultValues: { code: "", displayOrder: 1, isOptional: false },
  });

  useEffect(() => {
    if (!open) return;
    reset({
      code: step?.code ?? "",
      roomTypeId: step?.roomType.id,
      displayOrder: step?.displayOrder ?? suggestedOrder,
      isOptional: step?.isOptional ?? false,
    });
  }, [open, reset, step, suggestedOrder]);

  const onSubmit = async (values: StepFormValues) => {
    const payload = {
      ...values,
      code: values.code.trim().toUpperCase(),
    };

    try {
      if (step) {
        await updateMutation.mutateAsync({ serviceId, stepId: step.id, payload });
      } else {
        await createMutation.mutateAsync({ serviceId, payload });
      }
      onOpenChange(false);
    } catch {
      // Mutation hook đã hiển thị thông báo lỗi và giữ form mở để người dùng sửa.
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={isEditing ? t.editTitle : t.createTitle}
        description={t.description}
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="step-code">{t.code}</Label>
            <Input
              id="step-code"
              placeholder={t.codePlaceholder}
              autoComplete="off"
              className="uppercase"
              {...register("code")}
            />
            {errors.code && <p className="text-xs text-red-600">{errors.code.message}</p>}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="step-room-type">{t.roomType}</Label>
            <Controller
              control={control}
              name="roomTypeId"
              render={({ field }) => (
                <SearchableSelect
                  id="step-room-type"
                  value={field.value ? String(field.value) : ""}
                  onChange={(value) => field.onChange(value ? Number(value) : undefined)}
                  disabled={roomTypes.isLoading || roomTypes.data?.length === 0}
                  options={(roomTypes.data ?? []).map((roomType) => ({
                    value: String(roomType.id),
                    label: roomType.name,
                  }))}
                  placeholder={t.selectRoomType}
                  searchPlaceholder={t.filterRoomTypes}
                  emptyMessage={t.noRoomType}
                />
              )}
            />
            {roomTypes.isError && (
              <p className="text-xs text-red-600">{t.roomTypesFailed}</p>
            )}
            {roomTypes.data?.length === 0 && (
              <p className="text-xs text-amber-700">
                {t.noRoomTypesBefore}
                <Link href="/admin/room-types" className="font-medium underline">
                  {t.noRoomTypesLink}
                </Link>
                .
              </p>
            )}
            {errors.roomTypeId && (
              <p className="text-xs text-red-600">{errors.roomTypeId.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="step-order">{t.order}</Label>
            <Input id="step-order" type="number" min={1} {...register("displayOrder")} />
            <p className="text-xs text-slate-500">
              {t.orderHint}
            </p>
            {errors.displayOrder && (
              <p className="text-xs text-red-600">{errors.displayOrder.message}</p>
            )}
          </div>

          <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 p-3">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-slate-900"
              {...register("isOptional")}
            />
            <span>
              <span className="block text-sm font-medium text-slate-900">{t.optional}</span>
              <span className="block text-xs text-slate-500">
                {t.optionalHint}
              </span>
            </span>
          </label>

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              onClick={() => onOpenChange(false)}
            >
              {all.common.cancel}
            </Button>
            <Button
              type="submit"
              isLoading={isPending}
              disabled={roomTypes.data?.length === 0}
            >
              {isEditing ? all.common.saveChanges : t.add}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

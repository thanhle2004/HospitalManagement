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
import { useCreatePatientType, useUpdatePatientType } from "../hooks";
import type { PatientType } from "../types";

function buildSchema(t: Messages) {
  return z.object({
    code: z.string().min(1, t.catalog.patientTypes.codeRequired),
    name: z.string().min(1, t.common.nameRequired),
    description: z.string().optional(),
  });
}
type FormValues = z.infer<ReturnType<typeof buildSchema>>;

interface PatientTypeFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  patientType?: PatientType;
}

export function PatientTypeFormDialog({ open, onOpenChange, patientType }: PatientTypeFormDialogProps) {
  const isEditing = !!patientType;
  const createMutation = useCreatePatientType();
  const updateMutation = useUpdatePatientType();
  const isPending = createMutation.isPending || updateMutation.isPending;
  const all = useT();
  const t = all.catalog.patientTypes;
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
        code: patientType?.code ?? "",
        name: patientType?.name ?? "",
        description: patientType?.description ?? "",
      });
    }
  }, [open, patientType, reset]);

  const onSubmit = (values: FormValues) => {
    const action = isEditing
      ? updateMutation.mutateAsync({ id: patientType.id, payload: values })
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
            <Label htmlFor="code">{t.code}</Label>
            <Input id="code" placeholder={t.codePlaceholder} {...register("code")} />
            {errors.code && <p className="text-xs text-red-600">{errors.code.message}</p>}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="name">{t.nameLabel}</Label>
            <Input id="name" {...register("name")} />
            {errors.name && <p className="text-xs text-red-600">{errors.name.message}</p>}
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

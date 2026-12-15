"use client";

import { useEffect, useMemo } from "react";
import { useT } from "@/i18n/provider";
import type { Messages } from "@/i18n/messages";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useCreateService, useUpdateService } from "../hooks";
import type { ClinicService } from "../types";

function buildServiceSchema(t: Messages["services"]["form"]) {
  return z.object({
    code: z
      .string()
      .trim()
      .min(1, t.codeRequired)
      .regex(/^[A-Za-z0-9_-]+$/, t.codeFormat),
    name: z.string().trim().min(1, t.nameRequired),
    description: z.string(),
  });
}

type ServiceFormValues = z.infer<ReturnType<typeof buildServiceSchema>>;

interface ServiceFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  service?: ClinicService;
  onCreated?: (service: ClinicService) => void;
}

export function ServiceFormDialog({
  open,
  onOpenChange,
  service,
  onCreated,
}: ServiceFormDialogProps) {
  const isEditing = !!service;
  const createMutation = useCreateService();
  const updateMutation = useUpdateService();
  const isPending = createMutation.isPending || updateMutation.isPending;
  const all = useT();
  const t = all.services.form;
  const serviceSchema = useMemo(() => buildServiceSchema(t), [t]);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ServiceFormValues>({
    resolver: zodResolver(serviceSchema),
    defaultValues: { code: "", name: "", description: "" },
  });

  useEffect(() => {
    if (!open) return;
    reset({
      code: service?.code ?? "",
      name: service?.name ?? "",
      description: service?.description ?? "",
    });
  }, [open, reset, service]);

  const onSubmit = async (values: ServiceFormValues) => {
    const payload = {
      code: values.code.trim().toUpperCase(),
      name: values.name.trim(),
      description: values.description.trim(),
    };

    try {
      if (service) {
        await updateMutation.mutateAsync({ id: service.id, payload });
      } else {
        const created = await createMutation.mutateAsync(payload);
        onCreated?.(created);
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
            <Label htmlFor="service-code">{t.code}</Label>
            <Input
              id="service-code"
              placeholder={t.codePlaceholder}
              autoComplete="off"
              className="uppercase"
              {...register("code")}
            />
            <p className="text-xs text-slate-500">{t.codeHint}</p>
            {errors.code && <p className="text-xs text-red-600">{errors.code.message}</p>}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="service-name">{t.name}</Label>
            <Input
              id="service-name"
              placeholder={t.namePlaceholder}
              {...register("name")}
            />
            {errors.name && <p className="text-xs text-red-600">{errors.name.message}</p>}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="service-description">{all.common.descriptionOptional}</Label>
            <Textarea
              id="service-description"
              placeholder={t.descriptionPlaceholder}
              {...register("description")}
            />
          </div>

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              onClick={() => onOpenChange(false)}
            >
              {all.common.cancel}
            </Button>
            <Button type="submit" isLoading={isPending}>
              {isEditing ? all.common.saveChanges : t.createAndDesign}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

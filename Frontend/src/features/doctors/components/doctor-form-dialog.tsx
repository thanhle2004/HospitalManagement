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
import { useCreateDoctor } from "../hooks";

function buildSchema(t: Messages["doctors"]["form"]) {
  return z.object({
    email: z.string().min(1, t.emailRequired).email(t.emailInvalid),
    password: z.string().min(8, t.passwordMin),
    fullName: z.string().min(1, t.fullNameRequired),
    phone: z.string().optional(),
  });
}
type FormValues = z.infer<ReturnType<typeof buildSchema>>;

interface DoctorFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function DoctorFormDialog({ open, onOpenChange }: DoctorFormDialogProps) {
  const createMutation = useCreateDoctor();
  const all = useT();
  const t = all.doctors.form;
  const schema = useMemo(() => buildSchema(t), [t]);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  useEffect(() => {
    if (open) reset({ email: "", password: "", fullName: "", phone: "" });
  }, [open, reset]);

  const onSubmit = (values: FormValues) => {
    createMutation.mutateAsync(values).then(() => onOpenChange(false)).catch(() => {});
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={t.title}
        description={t.description}
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="fullName">{t.fullName}</Label>
            <Input id="fullName" {...register("fullName")} />
            {errors.fullName && <p className="text-xs text-red-600">{errors.fullName.message}</p>}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="email">{t.email}</Label>
            <Input id="email" type="email" {...register("email")} />
            {errors.email && <p className="text-xs text-red-600">{errors.email.message}</p>}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="password">{t.tempPassword}</Label>
            <Input id="password" type="text" {...register("password")} />
            {errors.password && <p className="text-xs text-red-600">{errors.password.message}</p>}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="phone">{t.phoneOptional}</Label>
            <Input id="phone" {...register("phone")} />
          </div>

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {all.common.cancel}
            </Button>
            <Button type="submit" isLoading={createMutation.isPending}>
              {all.doctors.createAccount}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

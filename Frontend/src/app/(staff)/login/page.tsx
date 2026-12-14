"use client";

import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useRouter } from "next/navigation";
import { useLogin, useSessionBootstrap } from "@/features/auth/hooks";
import { workspacePathFor } from "@/features/auth/workspace";
import { useAuthStore } from "@/features/auth/store";
import { ApiError } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import Link from "next/link";
import { HeartPulse } from "lucide-react";
import { useMemo } from "react";
import { useT } from "@/i18n/provider";
import { presentError } from "@/i18n/errors";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import type { Messages } from "@/i18n/messages";

function loginSchema(t: Messages) {
  return z.object({
    email: z.string().min(1, t.shell.login.emailRequired).email(t.shell.login.emailInvalid),
    password: z.string().min(1, t.shell.login.passwordRequired),
  });
}
type LoginFormValues = z.infer<ReturnType<typeof loginSchema>>;

export default function LoginPage() {
  const router = useRouter();
  useSessionBootstrap();
  const isInitialized = useAuthStore((s) => s.isInitialized);
  const user = useAuthStore((s) => s.user);
  const login = useLogin();
  const t = useT();
  const schema = useMemo(() => loginSchema(t), [t]);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormValues>({ resolver: zodResolver(schema) });

  // Cookie HttpOnly còn phiên hợp lệ -> vào thẳng dashboard.
  useEffect(() => {
    if (isInitialized && user) {
      router.replace(workspacePathFor(user.workspace));
    }
  }, [isInitialized, user, router]);

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <LanguageSwitcher className="absolute right-4 top-4" />
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-lg">{t.shell.login.title}</CardTitle>
          <p className="text-sm text-slate-500">{t.shell.login.subtitle}</p>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleSubmit((values) => login.mutate(values))}
            className="space-y-4"
            noValidate
          >
            <div className="space-y-1.5">
              <Label htmlFor="email">{t.shell.login.email}</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="admin@hospital.local"
                {...register("email")}
              />
              {errors.email && <p className="text-xs text-red-600">{errors.email.message}</p>}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password">{t.shell.login.password}</Label>
              <Input
                id="password"
                type="password"
                autoComplete="current-password"
                {...register("password")}
              />
              {errors.password && (
                <p className="text-xs text-red-600">{errors.password.message}</p>
              )}
            </div>

            {login.isError && (
              <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
                {login.error instanceof ApiError
                  ? presentError(login.error, t.shell.login.failed, t, { 401: t.shell.login.invalidCredentials, 403: t.shell.login.accountBlocked })
                  : t.shell.login.failed}
              </p>
            )}

            <Button type="submit" className="w-full" isLoading={login.isPending}>
              {t.shell.login.submit}
            </Button>
          </form>

          <div className="mt-5 border-t border-slate-100 pt-4">
            <Link
              href="/patient/login"
              className="flex items-center justify-center gap-2 rounded-lg bg-teal-50 px-3 py-2.5 text-sm font-semibold text-teal-700 hover:bg-teal-100"
            >
              <HeartPulse className="h-4 w-4" />
              {t.shell.login.patientPortal}
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

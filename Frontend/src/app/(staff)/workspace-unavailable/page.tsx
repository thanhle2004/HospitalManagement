"use client";

import { ShieldAlert } from "lucide-react";
import { AuthGuard } from "@/components/layout/auth-guard";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useLogout } from "@/features/auth/hooks";
import { useAuthStore } from "@/features/auth/store";
import { useT } from "@/i18n/provider";

function WorkspaceUnavailableContent() {
  const user = useAuthStore((state) => state.user);
  const logout = useLogout();
  const t = useT();

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
      <Card className="w-full max-w-lg p-8 text-center">
        <ShieldAlert className="mx-auto mb-4 h-10 w-10 text-amber-600" />
        <h1 className="text-xl font-semibold">{t.shell.workspaceUnavailable.title}</h1>
        <p className="mt-2 text-sm text-slate-600">{t.shell.workspaceUnavailable.body}</p>
        <p className="mt-4 text-xs text-slate-500">
          {t.shell.workspaceUnavailable.roles} {user?.effectiveRoles.join(", ") || t.shell.workspaceUnavailable.unassigned}
        </p>
        <Button
          className="mt-6"
          variant="outline"
          isLoading={logout.isPending}
          onClick={() => logout.mutate()}
        >
          {t.shell.signOut}
        </Button>
      </Card>
    </main>
  );
}

export default function WorkspaceUnavailablePage() {
  return (
    <AuthGuard>
      <WorkspaceUnavailableContent />
    </AuthGuard>
  );
}

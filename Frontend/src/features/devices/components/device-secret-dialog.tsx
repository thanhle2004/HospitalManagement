"use client";

import { useState } from "react";
import { Copy, Check, TriangleAlert } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n/provider";

interface DeviceSecretDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  deviceCode: string;
  secret: string;
}

export function DeviceSecretDialog({
  open,
  onOpenChange,
  deviceCode,
  secret,
}: DeviceSecretDialogProps) {
  const [copied, setCopied] = useState(false);
  const t = useT().facilities.devices;

  const handleCopy = async () => {
    await navigator.clipboard.writeText(secret);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={t.secretTitle(deviceCode)}>
        <div className="space-y-4">
          <div className="flex items-start gap-2 rounded-md bg-amber-50 p-3 text-sm text-amber-800">
            <TriangleAlert className="h-4 w-4 shrink-0 translate-y-0.5" />
            <p>
              {t.secretOnceBefore}<strong>{t.secretOnceStrong}</strong>{t.secretOnceAfter}
            </p>
          </div>

          <div className="flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 p-3 font-mono text-xs break-all">
            <span className="flex-1">{secret}</span>
            <Button variant="outline" size="sm" onClick={handleCopy} className="shrink-0">
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied ? t.copied : t.copy}
            </Button>
          </div>

          <Button className="w-full" onClick={() => onOpenChange(false)}>
            {t.savedClose}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

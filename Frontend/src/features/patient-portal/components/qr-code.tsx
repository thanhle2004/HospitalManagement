"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { useT } from "@/i18n/provider";

export function PatientQrCode({ token }: { token: string }) {
  const t = useT().patientPortal;
  const [source, setSource] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(token, {
      width: 240,
      margin: 2,
      errorCorrectionLevel: "M",
      color: { dark: "#0f172a", light: "#ffffff" },
    }).then((value) => {
      if (active) setSource(value);
    });
    return () => {
      active = false;
    };
  }, [token]);

  if (!source) return <div className="size-52 animate-pulse rounded-2xl bg-slate-100" />;

  return (
    <Image
      src={source}
      alt={t.qrAlt}
      width={208}
      height={208}
      unoptimized
      className="rounded-2xl"
      priority
    />
  );
}

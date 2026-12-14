import type { Metadata } from "next";
import { PatientPwa } from "@/features/patient-portal/components/patient-pwa";

export const metadata: Metadata = {
  title: "Smart Hospital",
  applicationName: "Smart Hospital",
  manifest: "/patient/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Smart Hospital", statusBarStyle: "default" },
  // Next 16 emits mobile-web-app-capable; retain Apple's legacy spelling too.
  other: { "apple-mobile-web-app-capable": "yes" },
  icons: { apple: [{ url: "/patient-pwa/v2/apple-touch-icon.png", sizes: "180x180" }] },
  formatDetection: { telephone: false },
};

export default function PatientLayout({ children }: { children: React.ReactNode }) {
  return <PatientPwa>{children}</PatientPwa>;
}

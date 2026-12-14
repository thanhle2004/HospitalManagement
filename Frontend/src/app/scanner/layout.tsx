import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "Smart Hospital Scanner", applicationName: "Hospital Scanner",
  manifest: "/scanner/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Hospital Scanner", statusBarStyle: "default" },
  icons: { apple: "/patient-pwa/v2/apple-touch-icon.png" },
};
export default function ScannerLayout({ children }: { children: React.ReactNode }) { return children; }

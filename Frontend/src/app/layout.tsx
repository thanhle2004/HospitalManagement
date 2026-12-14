import type { Metadata, Viewport } from "next";
import { Providers } from "./providers";
import { Toaster } from "@/components/layout/toaster";
import "./globals.css";
import { Geist } from "next/font/google";
import { cn } from "@/lib/utils";
import { I18nProvider } from "@/i18n/provider";
import { getRequestLocale } from "@/i18n/server";

const geist = Geist({subsets:['latin'],variable:'--font-sans'});

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getRequestLocale();
  return {
    title: "HospitalManagement",
    description: locale === "vi" ? "Hệ thống tối ưu luồng khám chữa bệnh" : "Hospital patient flow optimisation system",
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0369a1",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getRequestLocale();
  return (
    <html lang={locale} className={cn("h-full antialiased", "font-sans", geist.variable)}>
      <body className="min-h-full flex flex-col">
        <I18nProvider initialLocale={locale}>
          <Providers>
            {children}
            <Toaster />
          </Providers>
        </I18nProvider>
      </body>
    </html>
  );
}

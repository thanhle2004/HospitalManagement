"use client";

import { Languages } from "lucide-react";
import { LOCALES } from "@/i18n/config";
import { useI18n } from "@/i18n/provider";
import { cn } from "@/lib/utils";

/** Two-option language toggle; the choice is stored in a preference cookie, never in the URL. */
export function LanguageSwitcher({ className }: { className?: string }) {
  const { locale, setLocale, t } = useI18n();

  return (
    <div
      role="group"
      aria-label={t.common.switchLanguage}
      className={cn("inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white p-0.5 text-xs font-semibold", className)}
    >
      <Languages className="ml-1.5 h-3.5 w-3.5 text-slate-400" aria-hidden />
      {LOCALES.map((option) => (
        <button
          key={option}
          type="button"
          lang={option}
          aria-pressed={locale === option}
          aria-label={t.common.languageNames[option]}
          title={t.common.languageNames[option]}
          onClick={() => setLocale(option)}
          className={cn(
            "rounded-full px-2.5 py-1 uppercase transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500",
            locale === option ? "bg-sky-600 text-white" : "text-slate-600 hover:bg-slate-100",
          )}
        >
          {option}
        </button>
      ))}
    </div>
  );
}

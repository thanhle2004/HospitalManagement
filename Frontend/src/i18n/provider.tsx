"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { intlLocale, localeCookieString, type Locale } from "./config";
import { messages, type Messages } from "./messages";

interface I18nContextValue {
  locale: Locale;
  t: Messages;
  setLocale: (locale: Locale) => void;
  /** BCP 47 tag for Intl / toLocale* formatting. */
  intl: string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

/** Locale of the mounted browser UI, for event callbacks that run outside render. */
let activeLocale: Locale | null = null;

export function I18nProvider({ initialLocale, children }: { initialLocale: Locale; children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(initialLocale);

  useEffect(() => {
    activeLocale = locale;
    document.documentElement.lang = locale;
  }, [locale]);

  const setLocale = useCallback((next: Locale) => {
    document.cookie = localeCookieString(next);
    activeLocale = next;
    setLocaleState(next);
  }, []);

  const value = useMemo<I18nContextValue>(
    () => ({ locale, t: messages[locale], setLocale, intl: intlLocale(locale) }),
    [locale, setLocale],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const context = useContext(I18nContext);
  if (!context) throw new Error("useI18n must be used inside I18nProvider");
  return context;
}

/** Shorthand for the active dictionary inside components. */
export function useT(): Messages {
  return useI18n().t;
}

/**
 * Dictionary for code that runs after render in the browser (mutation callbacks, thrown
 * errors). It must not be used while rendering, where useT() keeps server and client equal.
 */
export function currentMessages(): Messages {
  if (activeLocale) return messages[activeLocale];
  const match = typeof document === "undefined" ? null : /(?:^|;\s*)hm_locale=(en|vi)(?:;|$)/.exec(document.cookie);
  return messages[(match?.[1] as Locale | undefined) ?? "en"];
}

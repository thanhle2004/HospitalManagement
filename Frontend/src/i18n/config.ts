export const LOCALES = ["en", "vi"] as const;
export type Locale = (typeof LOCALES)[number];

/** English is shown whenever no valid preference has been stored. */
export const DEFAULT_LOCALE: Locale = "en";

/** Presentation-only preference cookie. It carries no session or identity data. */
export const LOCALE_COOKIE = "hm_locale";
export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

export function resolveLocale(value: unknown): Locale {
  return isLocale(value) ? value : DEFAULT_LOCALE;
}

/** BCP 47 tag used for dates and numbers; en-GB keeps day-month order and a 24-hour clock. */
export function intlLocale(locale: Locale): string {
  return locale === "vi" ? "vi-VN" : "en-GB";
}

/** Serialises only the language preference cookie; session cookies are never touched. */
export function localeCookieString(locale: Locale): string {
  return `${LOCALE_COOKIE}=${locale}; Path=/; Max-Age=${LOCALE_COOKIE_MAX_AGE}; SameSite=Lax`;
}

/** Recognises text written in Vietnamese so an English interface does not echo it verbatim. */
export function containsVietnamese(text: string): boolean {
  return /[ăâđêôơưĂÂĐÊÔƠƯàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i.test(text);
}

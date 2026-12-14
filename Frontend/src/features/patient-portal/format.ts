export function shortVisitId(id: string): string {
  return id.split("-")[0]?.toUpperCase() ?? id;
}

/** `intl` is the BCP 47 tag of the active UI locale (see `useI18n().intl`). */
export function formatDateTime(value: string, intl: string): string {
  return new Intl.DateTimeFormat(intl, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

export function formatDate(value: string, intl: string): string {
  return new Intl.DateTimeFormat(intl, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(value));
}

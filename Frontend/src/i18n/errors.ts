import { ApiError } from "@/lib/api-client";
import { containsVietnamese } from "./config";
import { currentMessages } from "./provider";
import { messages, type Messages } from "./messages";

type ErrorCode = keyof Messages["common"]["errorCodes"];

function statusMessage(t: Messages, status: number): string {
  const http = t.common.httpErrors;
  if (status in http) return http[status as keyof typeof http];
  return status >= 500 ? http.server : http.other;
}

/**
 * Text for a failed request in the active language. Backend messages are free text in
 * Vietnamese, so the Vietnamese interface keeps showing them unchanged. The English
 * interface prefers the machine-readable code, then a backend message that is already
 * English, then the action-specific fallback with an explanation of the HTTP status.
 */
export function presentError(
  error: unknown,
  fallback: string,
  t: Messages = currentMessages(),
  /** Context-specific English text per HTTP status (e.g. 401 on a sign-in form means wrong credentials). */
  byStatus: Partial<Record<number, string>> = {},
): string {
  if (!(error instanceof ApiError)) return fallback;
  if (t === messages.vi) return error.message || fallback;
  if (error.code && error.code in t.common.errorCodes) return t.common.errorCodes[error.code as ErrorCode];
  if (error.message && !containsVietnamese(error.message)) return error.message;
  const specific = byStatus[error.statusCode];
  if (specific) return specific;
  return `${fallback}. ${statusMessage(t, error.statusCode)}`;
}

export function acceptsMutationOrigin(request: Request, publicOrigins = ""): boolean {
  if (["GET", "HEAD", "OPTIONS"].includes(request.method)) return true;
  const origin = request.headers.get("origin");
  if (!origin || origin === "null") return false;
  if (origin === new URL(request.url).origin) return true;
  // Explicit external origins for TLS-terminating reverse proxies. Do not trust
  // arbitrary forwarded headers or accept every tunnel hostname for mutations.
  return publicOrigins.split(",").some((entry) => {
    try {
      const url = new URL(entry.trim());
      return ["https:", "http:"].includes(url.protocol) && url.origin === entry.trim() && origin === url.origin;
    } catch {
      return false;
    }
  });
}

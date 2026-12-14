/* Patient PWA: deliberately no runtime cache, app-shell cache or background sync.
 * Bump the asset directory and CACHE together whenever these static files change.
 * Never add patient HTML, Next RSC payloads, APIs or generated QR images here.
 */
const CACHE_PREFIX = "smart-hospital-patient-static-";
const CACHE = `${CACHE_PREFIX}v2`;
const OFFLINE = "/patient-pwa/v2/offline.html";
const STATIC_ASSETS = [
  OFFLINE,
  "/patient-pwa/v2/icon-192.png",
  "/patient-pwa/v2/icon-512.png",
  "/patient-pwa/v2/maskable-512.png",
  "/patient-pwa/v2/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // Requests omit credentials and must not redirect to an authenticated page.
    await Promise.all(STATIC_ASSETS.map(async (path) => {
      const response = await fetch(path, { credentials: "omit", cache: "no-store", redirect: "error" });
      if (!response.ok) throw new Error("Patient offline assets unavailable");
      await cache.put(path, response);
    }));
    // Safe to activate immediately: no application bundles or pages are cached.
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  if (!url.search && STATIC_ASSETS.includes(url.pathname)) {
    event.respondWith((async () => (await (await caches.open(CACHE)).match(url.pathname)) ?? fetch(request))());
    return;
  }

  // Only document navigations receive a generic fallback. API, RSC, POST,
  // authentication and staff requests retain their normal network semantics.
  if (request.mode !== "navigate" || !(url.pathname === "/patient" || url.pathname.startsWith("/patient/"))) return;
  event.respondWith((async () => {
    try {
      return await fetch(request, { cache: "no-store" });
    } catch {
      return (await (await caches.open(CACHE)).match(OFFLINE)) ?? new Response(
        "Smart Hospital: network connection required. Please reconnect and reload the page. / Cần kết nối mạng. Vui lòng kết nối lại và tải lại trang.",
        { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } },
      );
    }
  })());
});

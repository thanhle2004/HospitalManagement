import type { MetadataRoute } from "next";

// A scoped Route Handler avoids the root manifest convention, which would
// automatically advertise the patient app on staff pages as well.
export const dynamic = "force-static";

function manifest(): MetadataRoute.Manifest {
  return {
    id: "/patient",
    name: "Smart Hospital",
    short_name: "Smart Hospital",
    description: "Đăng ký và theo dõi lượt khám tại Smart Hospital",
    lang: "vi",
    start_url: "/patient/login",
    scope: "/patient",
    display: "standalone",
    orientation: "portrait",
    theme_color: "#0369a1",
    background_color: "#f8fafc",
    icons: [
      { src: "/patient-pwa/v1/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/patient-pwa/v1/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/patient-pwa/v1/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

export function GET() {
  return Response.json(manifest(), {
    headers: { "Content-Type": "application/manifest+json", "Cache-Control": "public, max-age=0, must-revalidate" },
  });
}

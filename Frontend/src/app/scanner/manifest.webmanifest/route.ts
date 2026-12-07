export const dynamic = "force-static";
export function GET() {
  return Response.json({
    id: "/scanner/", name: "Smart Hospital Scanner", short_name: "Room Scanner",
    start_url: "/scanner", scope: "/scanner", display: "standalone", lang: "vi",
    theme_color: "#0369a1", background_color: "#f8fafc",
    icons: [192, 512].map((size) => ({ src: `/patient-pwa/v1/icon-${size}.png`, sizes: `${size}x${size}`, type: "image/png" })),
  }, { headers: { "Content-Type": "application/manifest+json" } });
}

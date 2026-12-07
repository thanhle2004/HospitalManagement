import type { NextRequest } from "next/server";
import { backendFetch, forbiddenOriginResponse, isSameOriginMutation } from "@/lib/server/backend-session";

type Context = { params: Promise<{ action: string }> };
async function handle(request: NextRequest, context: Context) {
  if (!isSameOriginMutation(request)) return forbiddenOriginResponse();
  const { action } = await context.params;
  const path = action === "login" && request.method === "POST" ? "/device-auth/login"
    : action === "me" && request.method === "GET" ? "/device-auth/me"
    : action === "check-in" && request.method === "POST" ? "/check-in" : null;
  if (!path) return new Response(null, { status: 404 });
  const headers = new Headers({ "Content-Type": "application/json" });
  if (action !== "login") {
    const authorization = request.headers.get("authorization");
    if (authorization) headers.set("Authorization", authorization);
  }
  try {
    const response = await backendFetch(path, {
      method: request.method, headers,
      body: request.method === "POST" ? await request.text() : undefined,
      signal: AbortSignal.timeout(15_000),
    });
    return new Response(response.body, { status: response.status, headers: {
      "Content-Type": "application/json", "Cache-Control": "no-store",
    } });
  } catch {
    return Response.json({ success: false, statusCode: 502, message: "Không kết nối được máy chủ. Vui lòng thử lại." },
      { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
export const GET = handle;
export const POST = handle;

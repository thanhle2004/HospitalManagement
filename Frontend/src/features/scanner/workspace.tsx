"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, envelopeFetch } from "@/lib/api-client";
import { startCamera } from "./camera";

type Identity = { id: string; code: string; name: string; room: { id: number; roomNumber: string; name: string } };
type Session = { accessToken: string; device: Identity };

function Camera({ session, onExpired }: { session: Session; onExpired: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [message, setMessage] = useState("Đang mở camera…");
  const [cameraError, setCameraError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused) return;
    const controller = new AbortController();
    let busy = false;
    let lastToken = "";
    let lastSeen = 0;
    let readyAt = 0;
    const scan = async (token: string) => {
      const now = Date.now();
      // Require removal of the same QR from view before accepting it again.
      const repeated = token === lastToken && now - lastSeen < 2_000;
      if (token === lastToken) lastSeen = now;
      if (busy || repeated || now < readyAt || controller.signal.aborted) return;
      lastToken = token; lastSeen = now;
      busy = true;
      setMessage("Đang check-in…");
      try {
        const data = await envelopeFetch<{ queuePosition: number; roomId: number }>("/api/scanner/check-in", {
          method: "POST", cache: "no-store", signal: controller.signal,
          headers: { Authorization: `Bearer ${session.accessToken}` }, body: JSON.stringify({ token }),
        });
        if (!controller.signal.aborted) setMessage(`Check-in thành công · Vị trí hàng đợi: ${data.queuePosition}. Sẵn sàng quét tiếp.`);
      } catch (error) {
        if (controller.signal.aborted) return;
        if (error instanceof ApiError && error.statusCode === 401) { onExpired(); return; }
        setMessage(`${error instanceof ApiError ? error.message : "Lỗi mạng, chưa xác nhận check-in. Thử lại khi có kết nối."} · Đưa mã ra khỏi camera rồi quét lại.`);
      } finally { busy = false; readyAt = Date.now() + 1_500; }
    };
    const suspend = () => { if (document.hidden) { controller.abort(); setPaused(true); } };
    document.addEventListener("visibilitychange", suspend);
    void startCamera(video.current!, scan, controller.signal).then(() => {
      if (!controller.signal.aborted) { setCameraError(false); setMessage("Sẵn sàng · Đưa mã QR của bệnh nhân vào khung hình."); }
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) {
        setCameraError(true);
        setMessage(error instanceof Error && error.name === "NotAllowedError"
          ? "Chưa được cấp quyền camera. Cho phép camera trong cài đặt trình duyệt rồi thử lại."
          : error instanceof Error && error.message.includes("HTTPS") ? error.message : "Không mở được camera. Kiểm tra quyền, camera đang bận hoặc không có camera.");
      }
    });
    return () => { controller.abort(); document.removeEventListener("visibilitychange", suspend); };
  }, [session, onExpired, attempt, paused]);
  return <section className="space-y-4">
    <video ref={video} autoPlay muted playsInline aria-label="Camera quét QR" className="aspect-square w-full rounded-2xl bg-slate-950 object-cover" />
    <p role="status" className="rounded-xl bg-sky-50 p-4 text-sm text-slate-900">{message}</p>
    {cameraError || paused ? <button className="rounded-xl bg-sky-700 p-3 text-white" onClick={() => { setPaused(false); setAttempt((n) => n + 1); }}>Mở lại camera</button>
      : <button className="rounded-xl border p-3" onClick={() => { setPaused(true); setMessage("Camera đã tạm dừng."); }}>Tạm dừng camera</button>}
  </section>;
}

export function ScannerWorkspace() {
  // Device session is intentionally memory-only: reload requires device login.
  const [session, setSession] = useState<Session | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const expired = useCallback(() => { setSession(null); setError("Phiên thiết bị đã hết hạn. Vui lòng đăng nhập lại."); }, []);
  useEffect(() => { void navigator.serviceWorker?.register("/scanner-sw.js", { scope: "/scanner" }).catch(() => {}); }, []);
  async function login(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    setPending(true); setError("");
    const body = JSON.stringify({ code: data.get("code"), secret: data.get("secret") });
    form.reset();
    try {
      const { accessToken } = await envelopeFetch<{ accessToken: string }>("/api/scanner/login", { method: "POST", cache: "no-store", body });
      const device = await envelopeFetch<Identity>("/api/scanner/me", { cache: "no-store", headers: { Authorization: `Bearer ${accessToken}` } });
      setSession({ accessToken, device });
    } catch (error) { setError(error instanceof ApiError ? error.message : "Không kết nối được máy chủ."); }
    finally { setPending(false); }
  }
  return <main className="mx-auto min-h-dvh max-w-md space-y-5 px-4 py-8 text-slate-900">
    <h1 className="text-2xl font-bold">Smart Hospital Scanner</h1>
    {session ? <>
      <section className="rounded-2xl border bg-white p-4">
        <p className="font-semibold">{session.device.name} · {session.device.code}</p>
        <p>Phòng {session.device.room.roomNumber} · {session.device.room.name}</p>
        <button className="mt-3 text-sm font-semibold text-red-700" onClick={() => setSession(null)}>Đăng xuất / Đổi thiết bị phòng</button>
      </section>
      <Camera session={session} onExpired={expired} />
    </> : <form onSubmit={login} className="space-y-4 rounded-2xl border bg-white p-5">
      <p className="text-sm">Đăng nhập bằng thiết bị phòng đã được quản trị viên cấp.</p>
      <label className="block">Device Code<input name="code" required autoComplete="off" className="mt-1 w-full rounded-lg border p-3" /></label>
      <label className="block">Secret<input name="secret" type="password" required autoComplete="off" className="mt-1 w-full rounded-lg border p-3" /></label>
      <button disabled={pending} className="w-full rounded-xl bg-sky-700 p-3 font-semibold text-white disabled:opacity-50">{pending ? "Đang đăng nhập…" : "Đăng nhập thiết bị"}</button>
      {error ? <p role="alert" className="text-sm text-red-700">{error}</p> : null}
    </form>}
    <p className="text-xs text-slate-500">Camera cần HTTPS và quyền truy cập. Có thể cài ứng dụng qua menu trình duyệt (iPhone: Safari → Chia sẻ → Thêm vào MH chính).</p>
  </main>;
}

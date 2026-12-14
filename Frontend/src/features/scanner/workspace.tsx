"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, envelopeFetch } from "@/lib/api-client";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { presentError } from "@/i18n/errors";
import { useT } from "@/i18n/provider";
import { startCamera } from "./camera";

type Identity = { id: string; code: string; name: string; room: { id: number; roomNumber: string; name: string } };
type Session = { accessToken: string; device: Identity };

function Camera({ session, onExpired }: { session: Session; onExpired: () => void }) {
  const all = useT();
  const t = all.scanner;
  const video = useRef<HTMLVideoElement>(null);
  const [message, setMessage] = useState(t.openingCamera);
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
      setMessage(t.checkingIn);
      try {
        const data = await envelopeFetch<{ queuePosition: number; roomId: number }>("/api/scanner/check-in", {
          method: "POST", cache: "no-store", signal: controller.signal,
          headers: { Authorization: `Bearer ${session.accessToken}` }, body: JSON.stringify({ token }),
        });
        if (!controller.signal.aborted) setMessage(t.checkInSuccess(data.queuePosition));
      } catch (error) {
        if (controller.signal.aborted) return;
        if (error instanceof ApiError && error.statusCode === 401) { onExpired(); return; }
        setMessage(`${error instanceof ApiError ? presentError(error, t.checkInFailed, all, t.checkInErrors) : t.networkError} · ${t.rescanHint}`);
      } finally { busy = false; readyAt = Date.now() + 1_500; }
    };
    const suspend = () => { if (document.hidden) { controller.abort(); setPaused(true); } };
    document.addEventListener("visibilitychange", suspend);
    void startCamera(video.current!, scan, controller.signal).then(() => {
      if (!controller.signal.aborted) { setCameraError(false); setMessage(t.ready); }
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) {
        setCameraError(true);
        setMessage(error instanceof Error && error.name === "NotAllowedError"
          ? t.permissionDenied
          : error instanceof Error && error.name === "InsecureContextError" ? t.httpsRequired : t.cameraUnavailable);
      }
    });
    return () => { controller.abort(); document.removeEventListener("visibilitychange", suspend); };
    // Messages are read once per camera session; a language switch applies to the next status update.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, onExpired, attempt, paused]);
  return <section className="space-y-4">
    <video ref={video} autoPlay muted playsInline aria-label={t.cameraLabel} className="aspect-square w-full rounded-2xl bg-slate-950 object-cover" />
    <p role="status" className="rounded-xl bg-sky-50 p-4 text-sm text-slate-900">{message}</p>
    {cameraError || paused ? <button className="rounded-xl bg-sky-700 p-3 text-white" onClick={() => { setPaused(false); setAttempt((n) => n + 1); }}>{t.reopenCamera}</button>
      : <button className="rounded-xl border p-3" onClick={() => { setPaused(true); setMessage(t.cameraPaused); }}>{t.pauseCamera}</button>}
  </section>;
}

export function ScannerWorkspace() {
  // Device session is intentionally memory-only: reload requires device login.
  const all = useT();
  const t = all.scanner;
  const [session, setSession] = useState<Session | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const expired = useCallback(() => { setSession(null); setError(t.sessionExpired); }, [t]);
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
    } catch (error) { setError(error instanceof ApiError ? presentError(error, t.loginFailed, all, { 401: t.invalidDevice }) : t.serverUnreachable); }
    finally { setPending(false); }
  }
  return <main className="mx-auto min-h-dvh max-w-md space-y-5 px-4 py-8 text-slate-900">
    <div className="flex items-center justify-between gap-3">
      <h1 className="text-2xl font-bold">{t.title}</h1>
      <LanguageSwitcher />
    </div>
    {session ? <>
      <section className="rounded-2xl border bg-white p-4">
        <p className="font-semibold">{session.device.name} · {session.device.code}</p>
        <p>{t.room(session.device.room.roomNumber, session.device.room.name)}</p>
        <button className="mt-3 text-sm font-semibold text-red-700" onClick={() => setSession(null)}>{t.signOut}</button>
      </section>
      <Camera session={session} onExpired={expired} />
    </> : <form onSubmit={login} className="space-y-4 rounded-2xl border bg-white p-5">
      <p className="text-sm">{t.intro}</p>
      <label className="block">{t.deviceCode}<input name="code" required autoComplete="off" className="mt-1 w-full rounded-lg border p-3" /></label>
      <label className="block">{t.secret}<input name="secret" type="password" required autoComplete="off" className="mt-1 w-full rounded-lg border p-3" /></label>
      <button disabled={pending} className="w-full rounded-xl bg-sky-700 p-3 font-semibold text-white disabled:opacity-50">{pending ? t.signingIn : t.signIn}</button>
      {error ? <p role="alert" className="text-sm text-red-700">{error}</p> : null}
    </form>}
    <p className="text-xs text-slate-500">{t.footer}</p>
  </main>;
}

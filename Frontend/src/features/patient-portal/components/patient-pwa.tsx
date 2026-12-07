"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Download, Smartphone, WifiOff, X } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";

interface InstallEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISSED_KEY = "smart-hospital-pwa-install-dismissed-v1";
const DISMISSED_EVENT = "patient-pwa-dismissed";

function subscribeEnvironment(callback: () => void) {
  const standalone = window.matchMedia("(display-mode: standalone)");
  standalone.addEventListener("change", callback);
  window.addEventListener("appinstalled", callback);
  return () => {
    standalone.removeEventListener("change", callback);
    window.removeEventListener("appinstalled", callback);
  };
}

function environmentSnapshot() {
  if (window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone) return "standalone";
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (ios) return /CriOS|FxiOS|EdgiOS|OPiOS/.test(navigator.userAgent) ? "ios-other" : "ios";
  return "browser";
}

function subscribeNetwork(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

function subscribeDismissal(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(DISMISSED_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(DISMISSED_EVENT, callback);
  };
}

function dismissalSnapshot() {
  try { return localStorage.getItem(DISMISSED_KEY) === "1"; } catch { return false; }
}

export function PatientPwa({ children }: { children: React.ReactNode }) {
  const environment = useSyncExternalStore(subscribeEnvironment, environmentSnapshot, () => "browser");
  const online = useSyncExternalStore(subscribeNetwork, () => navigator.onLine, () => true);
  const persistedDismissal = useSyncExternalStore(subscribeDismissal, dismissalSnapshot, () => false);
  const [dismissed, setDismissed] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [installEvent, setInstallEvent] = useState<InstallEvent | null>(null);
  const [instructionsOpen, setInstructionsOpen] = useState(false);
  const [installError, setInstallError] = useState(false);

  useEffect(() => {
    // Production includes `next start` on localhost. Development remains free
    // of a worker so hot reload and debug assets are never affected.
    if (process.env.NODE_ENV !== "production" || !window.isSecureContext || !("serviceWorker" in navigator)) return;
    void navigator.serviceWorker.register("/patient-sw.js", {
      // Includes the existing /patient dashboard as well as /patient/*.
      scope: "/patient",
      updateViaCache: "none",
    }).catch(() => {
      // Registration failure must never prevent online care or authentication.
      console.warn("Smart Hospital: không thể bật trang thông báo ngoại tuyến.");
    });
  }, []);

  useEffect(() => {
    const beforeInstall = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as InstallEvent);
    };
    const onInstalled = () => { setInstalled(true); setInstallEvent(null); setInstructionsOpen(false); };
    window.addEventListener("beforeinstallprompt", beforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", beforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const dismiss = () => {
    setDismissed(true);
    setInstructionsOpen(false);
    // Only a UI preference; never store patient identity or credentials here.
    try { localStorage.setItem(DISMISSED_KEY, "1"); } catch { /* private browsing */ }
    window.dispatchEvent(new Event(DISMISSED_EVENT));
  };

  const install = async () => {
    if (!installEvent) { setInstructionsOpen(true); return; }
    setInstallError(false);
    try {
      // Invoke only from this click; never automatically interrupt the patient.
      await installEvent.prompt();
      const result = await installEvent.userChoice;
      if (result.outcome === "accepted") setInstalled(true);
      else dismiss();
    } catch { setInstallError(true); }
    finally { setInstallEvent(null); }
  };

  const showInstall = !installed && environment !== "standalone" && !dismissed && !persistedDismissal &&
    (installEvent || environment.startsWith("ios") || installError);

  return (
    <>
      {!online ? (
        <section className="flex min-h-dvh items-center justify-center bg-slate-50 px-6 py-[max(2rem,env(safe-area-inset-top))] text-center" role="alert">
          <div className="max-w-sm">
            <WifiOff className="mx-auto mb-4 size-10 text-sky-700" />
            <h1 className="text-xl font-bold text-slate-900">Cần kết nối mạng</h1>
            <p className="my-4 text-sm leading-6 text-slate-600">Vui lòng kết nối Internet để cập nhật lượt khám. Không thể đăng ký, check-in hoặc xử lý lượt khám khi ngoại tuyến.</p>
            <a href="/patient/login" className="inline-block rounded-xl bg-sky-700 px-5 py-3 text-sm font-semibold text-white">Thử kết nối lại</a>
          </div>
        </section>
      ) : null}
      <div hidden={!online} inert={!online}>
        {showInstall ? (
          <aside aria-label="Cài đặt Smart Hospital" className="border-b border-sky-100 bg-sky-50 px-4 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] text-sky-900">
            <div className="mx-auto flex max-w-xl items-center justify-between gap-3">
              <button type="button" onClick={() => void install()} className="flex min-h-10 items-center gap-2 text-left text-xs font-semibold">
                <Download className="size-4 shrink-0" />Thêm Smart Hospital vào màn hình chính
              </button>
              <button type="button" onClick={dismiss} aria-label="Ẩn gợi ý cài đặt" className="grid size-10 shrink-0 place-items-center rounded-lg hover:bg-sky-100"><X className="size-4" /></button>
            </div>
            {installError ? <p role="status" className="mx-auto max-w-xl pb-2 text-xs">Không thể mở hộp thoại cài đặt. Bạn có thể dùng menu trình duyệt để thêm vào màn hình chính.</p> : null}
          </aside>
        ) : null}
        {children}
      </div>
      <Dialog open={instructionsOpen && online && environment !== "standalone"} onOpenChange={setInstructionsOpen}>
        <DialogContent title="Thêm Smart Hospital" description="Mở nhanh từ màn hình chính của bạn." className="max-h-[calc(100dvh-4rem)] w-[calc(100%-2rem)] overflow-y-auto rounded-2xl">
          <Smartphone className="mb-3 size-8 text-sky-700" />
          {environment === "ios-other" ? <p className="mb-3 text-sm text-slate-600">Mở trang này trong Safari để thực hiện các bước sau.</p> : null}
          {environment.startsWith("ios") ? (
            <p className="text-sm leading-7 text-slate-700">Trong Safari, nhấn <strong>Chia sẻ</strong> → <strong>Thêm vào Màn hình chính</strong> → <strong>Thêm</strong>. Nếu có tùy chọn <strong>Mở dưới dạng ứng dụng web</strong>, hãy bật tùy chọn đó.</p>
          ) : (
            <p className="text-sm leading-7 text-slate-700">Mở menu trình duyệt và chọn <strong>Cài đặt ứng dụng</strong> hoặc <strong>Thêm vào màn hình chính</strong> nếu có.</p>
          )}
          <button type="button" onClick={dismiss} className="mt-5 w-full rounded-xl bg-sky-700 px-4 py-3 text-sm font-semibold text-white">Đã hiểu</button>
        </DialogContent>
      </Dialog>
    </>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  UserSquare2,      // Thay cho Stethoscope
  CalendarDays,     // Thay cho CalendarClock
  ShieldCheck,      // Thay cho Tags (Loại phòng khám)
  LayoutGrid,       // Thay cho DoorOpen (Phòng khám vật lý)
  QrCode,           // Thay cho Smartphone (Thiết bị QR)
  ListChecks,       // Thay cho ClipboardList (Dịch vụ khám)
  UserCog2,         // Thay cho Users (Phân loại BN)
  Users,            // Thay cho Users (Danh sách BN)
  ListOrdered,
  Activity,         // Thay cho History (Nhật ký)
  FlaskConical,     // Mô phỏng luồng bệnh nhân
  Shield,
  // Lucide icons bổ sung cho các nhóm
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useT } from "@/i18n/provider";
import type { Messages } from "@/i18n/messages";

type NavKey = keyof Messages["shell"]["nav"];

// Định nghĩa cấu trúc item mới bao gồm nhóm (section)
const NAV_ITEMS = [
  { section: "overview", items: [
    { href: "/admin", label: "dashboard", icon: LayoutDashboard, built: true },
  ]},
  { section: "doctors", items: [
    { href: "/admin/doctors", label: "doctorList", icon: UserSquare2, built: true },
    { href: "/admin/doctor-assignments", label: "doctorAssignments", icon: CalendarDays, built: true },
  ]},
  { section: "facilities", items: [
    { href: "/admin/room-types", label: "roomTypes", icon: ShieldCheck, built: true },
    { href: "/admin/rooms", label: "rooms", icon: LayoutGrid, built: true },
    { href: "/admin/devices", label: "devices", icon: QrCode, built: true },
  ]},
  { section: "services", items: [
    { href: "/admin/services", label: "serviceList", icon: ListChecks, built: true },
  ]},
  { section: "patients", items: [
    { href: "/admin/patient-types", label: "patientTypes", icon: UserCog2, built: true },
    { href: "/admin/patients", label: "patientList", icon: Users, built: true },
  ]},
  { section: "system", items: [
    { href: "/admin/roles", label: "roles", icon: Shield, built: true },
    { href: "/admin/queue", label: "queue", icon: ListOrdered, built: true },
    { href: "/admin/activity-logs", label: "activityLogs", icon: Activity, built: true },
    { href: "/admin/simulation", label: "simulation", icon: FlaskConical, built: true },
    { href: "/admin/ai-routing-lab", label: "aiRoutingLab", icon: FlaskConical, built: true },
  ]},
] as const satisfies readonly { section: NavKey; items: readonly { href: string; label: NavKey; icon: unknown; built: boolean }[] }[];

export function StaffSidebar() {
  const pathname = usePathname();
  const t = useT();

  return (
    <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white md:flex">
      <nav aria-label={t.shell.nav.mainNavigation} className="flex-1 space-y-6 p-4">
        {NAV_ITEMS.map(({ section, items }) => (
          <div key={section} className="space-y-1.5">
            {/* Tiêu đề nhóm */}
            <h3 className="px-3 text-xs font-bold uppercase tracking-wider text-slate-500">
              {t.shell.nav[section]}
            </h3>
            
            {/* Các item trong nhóm */}
            {items.map(({ href, label, icon: Icon, built }) => {
              // Kiểm tra active chính xác hoặc là path con
              const isActive = href === "/admin" 
                ? pathname === "/admin" 
                : pathname === href || pathname.startsWith(`${href}/`);
              
              return (
                <Link
                  key={href}
                  href={built ? href : "#"}
                  aria-disabled={!built}
                  title={built ? undefined : t.shell.nav.comingLater}
                  className={cn(
                    "flex items-center gap-3.5 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors",
                    // Style Active mới: nền xanh nhạt, chữ xanh đậm
                    isActive 
                      ? "bg-sky-100 text-sky-900" 
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
                    // Style cho item chưa built
                    !built && "cursor-not-allowed opacity-40 hover:bg-transparent hover:text-slate-600",
                  )}
                  onClick={(e) => {
                    if (!built) e.preventDefault();
                  }}
                >
                  <Icon className={cn("h-5 w-5", isActive ? "text-sky-700" : "text-slate-500")} />
                  {t.shell.nav[label]}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
    </aside>
  );
}

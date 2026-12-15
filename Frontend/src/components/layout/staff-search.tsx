"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { useAuthStore } from "@/features/auth/store";
import { doctorsApi } from "@/features/doctors/api";
import { roomsApi } from "@/features/rooms/api";
import { patientsApi } from "@/features/patients/api";
import { useT } from "@/i18n/provider";
import { Input } from "../ui/input";
import { normalizeSearch } from "../ui/use-table-filter";

type Destination = "doctors" | "patients" | "rooms";
type Selection = { path: string; term: string; revision: number };
const SearchContext = createContext<{
  selection: Selection | null;
  navigate: (target: Destination, term: string) => void;
} | null>(null);

export function StaffSearchProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [selection, setSelection] = useState<Selection | null>(null);

  const [previousPath, setPreviousPath] = useState(pathname);
  const [pending, setPending] = useState<Selection | null>(null);
  if (previousPath !== pathname) {
    setPreviousPath(pathname);
    setSelection(pending?.path === pathname ? pending : null);
    setPending(null);
  }

  function navigate(target: Destination, term: string) {
    const path = "/admin/" + target;
    const next = { path, term, revision: (selection?.revision ?? 0) + 1 };
    if (pathname === path) setSelection(next);
    else {
      setPending(next);
      router.push(path);
    }
  }

  return <SearchContext.Provider value={{ selection, navigate }}>{children}</SearchContext.Provider>;
}

export function useStaffSearch(target: Destination) {
  const selection = useContext(SearchContext)?.selection;
  return selection?.path === "/admin/" + target ? selection : null;
}

export function StaffSearch() {
  const t = useT();
  const context = useContext(SearchContext);
  const permissions = useAuthStore((state) => state.user?.effectivePermissions);
  const [input, setInput] = useState("");
  const [open, setOpen] = useState(false);
  const client = useQueryClient();
  const request = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [active, setActive] = useState(0);
  const [results, setResults] = useState<{ target: Destination; count: number }[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const term = input.trim();
  const visible = open && !!term;
  const canDoctors = !!permissions?.includes("staff.manage");
  const canRooms = !!permissions?.includes("rooms.read");
  const canPatients = !!permissions?.includes("patients.manage");
  const labels = {
    doctors: t.shell.nav.doctorList,
    rooms: t.shell.nav.rooms,
    patients: t.shell.nav.patientList,
  };
  const selected = results[active] ?? results[0];

  function close() {
    clearTimeout(timer.current);
    request.current++;
    setOpen(false);
    setActive(0);
    setResults([]);
    setFailed(false);
  }

  function choose(target: Destination) {
    context?.navigate(target, term);
    setInput("");
    close();
  }

  async function search(value: string, submit: boolean) {
    const id = ++request.current;
    const query = normalizeSearch(value);
    setLoading(true);
    const tasks: Promise<{ target: Destination; count: number }>[] = [];
    if (canDoctors) tasks.push(client.fetchQuery({
      queryKey: ["doctors"], queryFn: doctorsApi.list, staleTime: 30000,
    }).then((rows) => ({
      target: "doctors" as const,
      count: rows.filter((d) => normalizeSearch([d.profile?.fullName, d.email, d.profile?.phone].join(" ")).includes(query)).length,
    })));
    if (canPatients) tasks.push(patientsApi.list({ search: value, page: 1, limit: 1 })
      .then(({ total }) => ({ target: "patients" as const, count: total })));
    if (canRooms) tasks.push(client.fetchQuery({
      queryKey: ["rooms"], queryFn: roomsApi.list, staleTime: 30000,
    }).then((rows) => ({
      target: "rooms" as const,
      count: rows.filter((r) => normalizeSearch([r.roomNumber, r.name, r.roomType.name].join(" ")).includes(query)).length,
    })));

    const settled = await Promise.allSettled(tasks);
    if (id !== request.current) return;
    const found = settled.flatMap((item) => item.status === "fulfilled" && item.value.count ? [item.value] : []);
    setLoading(false);
    setFailed(settled.some((item) => item.status === "rejected"));
    setResults(found);
    if (submit && found.length) {
      context?.navigate(found[0].target, value);
      setInput("");
      close();
    }
  }

  function schedule(value: string) {
    close();
    setOpen(true);
    setLoading(!!value.trim());
    if (value.trim()) timer.current = setTimeout(() => search(value.trim(), false), 350);
  }

  useEffect(() => () => {
    clearTimeout(timer.current);
    request.current++;
  }, []);

  if (!canDoctors && !canPatients && !canRooms) return null;
  return (
    <div className="relative w-full max-w-xl" onBlur={(e) => {
      if (!e.currentTarget.contains(e.relatedTarget)) close();
    }}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
      <Input type="search" role="combobox" autoComplete="off" aria-expanded={visible}
        aria-controls={visible ? "staff-results" : undefined}
        aria-activedescendant={visible && !loading && selected ? "search-" + selected.target : undefined}
        placeholder={t.shell.searchPlaceholder} aria-label={t.shell.searchPlaceholder}
        className="w-full rounded-full bg-slate-100 pl-10 pr-4 text-sm focus-visible:ring-sky-500"
        value={input} onFocus={() => schedule(input)}
        onChange={(event) => {
          setInput(event.target.value);
          schedule(event.target.value);
        }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === "Escape") { event.preventDefault(); close(); }
          if (event.key === "Enter" && term) {
            event.preventDefault();
            if (visible && !loading && selected) choose(selected.target);
            else { clearTimeout(timer.current); setOpen(true); void search(term, true); }
          }
          if (["ArrowDown", "ArrowUp"].includes(event.key) && results.length) {
            event.preventDefault();
            setActive((active + (event.key === "ArrowDown" ? 1 : -1) + results.length) % results.length);
          }
        }}
      />
      {visible && (
        <div id="staff-results" role="listbox" aria-label={t.common.search}
          className="absolute top-full z-40 mt-2 w-full rounded-xl border border-slate-200 bg-white p-2 text-sm shadow-lg">
          {loading ? <p className="p-2 text-slate-500">{t.common.loading}</p> : <>
            {results.map((item) => (
              <button key={item.target} id={"search-" + item.target} type="button" role="option"
                tabIndex={-1} aria-selected={selected === item} onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(item.target)}
                className="flex w-full justify-between rounded-lg px-3 py-2 text-left hover:bg-slate-100 aria-selected:bg-sky-50 aria-selected:text-sky-800">
                <span>{labels[item.target]}</span><span>{item.count}</span>
              </button>
            ))}
            {failed
              ? <p className="p-2 text-red-600">{t.common.loadFailed}</p>
              : !results.length && <p className="p-2 text-slate-500">{t.common.noResults}</p>}
          </>}
        </div>
      )}
    </div>
  );
}

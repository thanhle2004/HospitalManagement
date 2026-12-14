"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { CalendarPlus } from "lucide-react";
import { PatientPageHeader } from "@/features/patient-portal/components/patient-page-header";
import { PatientState } from "@/features/patient-portal/components/patient-state";
import { VisitCard } from "@/features/patient-portal/components/visit-card";
import { usePatientVisits } from "@/features/patient-portal/hooks";
import { useT } from "@/i18n/provider";

type VisitFilter = "ACTIVE" | "HISTORY";

export default function PatientVisitsPage() {
  const t = useT().patientPortal.visits;
  const [filter, setFilter] = useState<VisitFilter>("ACTIVE");
  const visits = usePatientVisits();
  const filtered = useMemo(() => {
    return [...(visits.data ?? [])]
      .filter((visit) =>
        filter === "ACTIVE"
          ? visit.status !== "COMPLETED" && visit.status !== "CANCELLED"
          : visit.status === "COMPLETED" || visit.status === "CANCELLED",
      )
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }, [filter, visits.data]);

  return (
    <div>
      <PatientPageHeader title={t.title} description={t.description} />
      <div className="mb-5 grid grid-cols-2 rounded-2xl bg-slate-100 p-1">
        {(["ACTIVE", "HISTORY"] as VisitFilter[]).map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => setFilter(value)}
            className={`h-10 rounded-xl text-sm font-semibold transition ${filter === value ? "bg-white text-sky-700 shadow-sm" : "text-slate-500"}`}
          >
            {value === "ACTIVE" ? t.active : t.history}
          </button>
        ))}
      </div>

      {visits.isLoading ? (
        <PatientState variant="loading" description={t.loading} />
      ) : visits.isError ? (
        <PatientState variant="error" description={t.error} />
      ) : filtered.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-200 bg-white p-7 text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-sky-50 text-sky-700"><CalendarPlus className="size-5" /></span>
          <h2 className="mt-3 text-sm font-semibold text-slate-900">{filter === "ACTIVE" ? t.noActive : t.noHistory}</h2>
          <p className="mt-1 text-xs leading-5 text-slate-500">{filter === "ACTIVE" ? t.noActiveHint : t.noHistoryHint}</p>
          {filter === "ACTIVE" ? <Link href="/patient/services" className="mt-4 inline-flex h-10 items-center rounded-xl bg-sky-600 px-4 text-sm font-semibold text-white">{t.chooseService}</Link> : null}
        </div>
      ) : (
        <div className="space-y-3">{filtered.map((visit) => <VisitCard key={visit.id} visit={visit} />)}</div>
      )}
    </div>
  );
}

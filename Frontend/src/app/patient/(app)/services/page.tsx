"use client";

import { useMemo, useState } from "react";
import { Search, Stethoscope } from "lucide-react";
import { Input } from "@/components/ui/input";
import { PatientPageHeader } from "@/features/patient-portal/components/patient-page-header";
import { PatientState } from "@/features/patient-portal/components/patient-state";
import { ServiceCard } from "@/features/patient-portal/components/service-card";
import { usePatientServices } from "@/features/patient-portal/hooks";
import { useI18n } from "@/i18n/provider";

export default function PatientServicesPage() {
  const { t: all, intl } = useI18n();
  const t = all.patientPortal.services;
  const [search, setSearch] = useState("");
  const services = usePatientServices();
  const filtered = useMemo(() => {
    const keyword = search.trim().toLocaleLowerCase(intl);
    if (!keyword) return services.data ?? [];
    return (services.data ?? []).filter((service) =>
      `${service.name} ${service.description ?? ""}`.toLocaleLowerCase(intl).includes(keyword),
    );
  }, [intl, search, services.data]);

  return (
    <div>
      <PatientPageHeader title={t.title} description={t.description} />
      <div className="relative mb-5">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4.5 -translate-y-1/2 text-slate-400" />
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t.searchPlaceholder}
          className="h-12 rounded-2xl border-slate-200 bg-white pl-10 shadow-sm"
        />
      </div>

      {services.isLoading ? (
        <PatientState variant="loading" description={t.loading} />
      ) : services.isError ? (
        <PatientState variant="error" description={t.error} />
      ) : filtered.length === 0 ? (
        <PatientState
          variant="empty"
          title={search ? t.notFound : t.empty}
          description={search ? t.tryAnother : t.emptyHint}
        />
      ) : (
        <>
          <div className="mb-3 flex items-center gap-2 text-xs text-slate-500">
            <Stethoscope className="size-4 text-sky-600" />
            {t.activeCount(filtered.length)}
          </div>
          <div className="space-y-3">{filtered.map((service) => <ServiceCard key={service.id} service={service} />)}</div>
        </>
      )}
    </div>
  );
}

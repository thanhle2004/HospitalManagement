"use client";

import { Card, CardContent } from "@/components/ui/card";
import { useT } from "@/i18n/provider";
import type { Messages } from "@/i18n/messages";
import type { MetricsSnapshot } from "../types";

type KpiMessages = Messages["simulation"]["kpi"];

function formatSimDuration(ms: number, t: KpiMessages): string {
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) return t.hms(hours, minutes, seconds);
  if (minutes > 0) return t.ms(minutes, seconds);
  return `${seconds}s`;
}

function formatMinutes(ms: number, t: KpiMessages, secondsUnit: string): string {
  if (ms <= 0) return t.zeroMinutes;
  const minutes = ms / 60_000;
  if (minutes < 1) return `${Math.round(ms / 1000)} ${secondsUnit}`;
  return t.minutes(minutes.toFixed(1));
}

interface KpiItem {
  label: string;
  value: string;
}

export function KpiStrip({ simTimeMs, metrics }: { simTimeMs: number; metrics: MetricsSnapshot }) {
  const sim = useT().simulation;
  const t = sim.kpi;
  const active =
    metrics.counters.visitsCreated - metrics.counters.visitsCompleted - metrics.counters.noShows;

  const items: KpiItem[] = [
    { label: t.simTime, value: formatSimDuration(simTimeMs, t) },
    { label: t.inSystem, value: String(Math.max(0, active)) },
    { label: t.waiting, value: String(metrics.counters.stepsWaiting) },
    { label: t.inService, value: String(metrics.counters.stepsInService) },
    { label: t.completed, value: String(metrics.counters.visitsCompleted) },
    { label: t.noShows, value: String(metrics.counters.noShows) },
    { label: t.avgWait, value: formatMinutes(metrics.waitingTimeMs.mean, t, sim.secondsUnit) },
    {
      label: t.throughput,
      value: t.perHour(metrics.throughputPerSimHour.toFixed(1)),
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
      {items.map((item) => (
        <Card key={item.label}>
          <CardContent className="p-3">
            <p className="text-xs text-slate-500">{item.label}</p>
            <p className="mt-1 text-lg font-semibold text-slate-900">{item.value}</p>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
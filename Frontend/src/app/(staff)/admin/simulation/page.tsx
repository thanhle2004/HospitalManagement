"use client";

import { useState } from "react";
import Link from "next/link";
import { BarChart3, FlaskConical, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { useCompareBenchmark, useRunBenchmark, useSimulationRuns } from "@/features/simulation/hooks";
import { useI18n, useT } from "@/i18n/provider";
import type { BenchmarkAlgorithm, BenchmarkProcessingProfile, BenchmarkRunResult, BenchmarkWorkflow } from "@/features/simulation/types";

const ALGORITHM_IDS: BenchmarkAlgorithm[] = ["SYSTEM", "SHORTEST_QUEUE", "ROUND_ROBIN", "RANDOM", "LEAST_UTILISED"];
const WORKFLOW_IDS: BenchmarkWorkflow[] = ["INDEPENDENT", "SEQUENTIAL", "PARTIAL"];
const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}s`;
const PROFILE_TIMES: Record<BenchmarkProcessingProfile, Record<string, number>> = {
  HOMOGENEOUS: { SERVICE_A: 300, SERVICE_B: 300, SERVICE_C: 300, SERVICE_D: 300, SERVICE_E: 300 },
  HETEROGENEOUS: { SERVICE_A: 300, SERVICE_B: 600, SERVICE_C: 420, SERVICE_D: 900, SERVICE_E: 240 },
};

function ScenarioStructure({ patientCount, workflow, processingProfile, seed, result }: { patientCount: number; workflow: BenchmarkWorkflow; processingProfile: BenchmarkProcessingProfile; seed: number; result?: BenchmarkRunResult }) {
  const t = useT().simulation.benchmark;
  const workflowInfo = t.workflows[workflow];
  const serviceIds = ["SERVICE_A", "SERVICE_B", "SERVICE_C", "SERVICE_D", "SERVICE_E"];
  const services = result?.services ?? serviceIds.map((id) => ({ id, dependencies: [], expectedAverageProcessTimeSeconds: PROFILE_TIMES[processingProfile][id], rooms: [`ROOM_${id.at(-1)}_1`, `ROOM_${id.at(-1)}_2`] }));
  return <Card data-testid="scenario-structure"><CardHeader><CardTitle>{t.structureTitle}</CardTitle></CardHeader><CardContent className="space-y-4 text-sm"><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5"><span><b>{t.patients}</b> {patientCount}</span><span><b>{t.workflow}</b> {workflowInfo.label}</span><span><b>{t.seed}</b> {seed}</span><span><b>{t.profile}</b> {t.profiles[processingProfile]}</span>{result && <span><b>{t.scenario}</b> {result.scenarioId}</span>}</div><div><b>{t.workflowGraph}</b> <span className="ml-2 font-mono">{workflowInfo.description}</span></div><div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">{services.map((service) => <div className="rounded border p-3" key={service.id}><p className="font-medium">{t.service(service.id.replace("SERVICE_", ""))}</p><p>{t.expectedTime((service.expectedAverageProcessTimeSeconds / 60).toFixed(1))}</p><p className="text-slate-500">{t.rooms(service.rooms.join(", "))}</p></div>)}</div></CardContent></Card>;
}

function Comparison({ results }: { results: BenchmarkRunResult[] }) {
  const { t: all, locale } = useI18n();
  const t = all.simulation.benchmark;
  const c = t.columns;
  // Backend labels are English; Vietnamese uses the client-side names for the same ids.
  const label = (item: BenchmarkRunResult) => (locale === "en" ? item.algorithmLabel : t.algorithms[item.algorithm] ?? item.algorithmLabel);
  const max = Math.max(...results.map((item) => item.metrics.averageWaitingTimeMs), 1);
  return <div className="space-y-5" data-testid="benchmark-comparison">
    <div className="max-h-[60dvh] overflow-auto rounded-lg border"><table className="w-full text-sm"><thead className="sticky top-0 z-10 bg-slate-50 text-left text-xs uppercase text-slate-500"><tr>{[c.algorithm, c.avgWait, c.p95Wait, c.avgLos, c.throughput, c.roomUtil].map((x) => <th className="px-4 py-3" title={x === c.throughput ? t.throughputHint : x === c.roomUtil ? t.roomUtilHint : undefined} key={x}>{x}</th>)}</tr></thead><tbody>{results.map((item) => <tr key={item.algorithm} className={item.algorithm === "SYSTEM" ? "border-t bg-sky-50" : "border-t"}><td className="px-4 py-3 font-medium">{label(item)}{item.algorithm === "SYSTEM" && <span className="ml-2 rounded bg-sky-600 px-2 py-0.5 text-xs text-white">SYSTEM</span>}</td><td className="px-4 py-3">{seconds(item.metrics.averageWaitingTimeMs)}</td><td className="px-4 py-3">{seconds(item.metrics.p95WaitingTimeMs)}</td><td className="px-4 py-3">{seconds(item.metrics.averageLengthOfStayMs)}</td><td className="px-4 py-3">{item.metrics.throughputPerSimHour.toFixed(1)}{t.perHour}</td><td className="px-4 py-3">{item.metrics.averageRoomUtilizationPct.toFixed(1)}%</td></tr>)}</tbody></table></div>
    <Card><CardHeader><CardTitle>{t.chartTitle}</CardTitle></CardHeader><CardContent className="space-y-3">{results.map((item) => <div key={item.algorithm} className="grid grid-cols-[minmax(150px,260px)_1fr_70px] items-center gap-3 text-sm"><span className={item.algorithm === "SYSTEM" ? "font-semibold text-sky-700" : ""}>{label(item)}</span><div className="h-5 rounded bg-slate-100"><div className={item.algorithm === "SYSTEM" ? "h-full rounded bg-sky-500" : "h-full rounded bg-slate-400"} style={{ width: `${Math.max(2, item.metrics.averageWaitingTimeMs / max * 100)}%` }} /></div><span className="text-right">{seconds(item.metrics.averageWaitingTimeMs)}</span></div>)}</CardContent></Card>
  </div>;
}

function Single({ result }: { result: BenchmarkRunResult }) {
  const t = useT().simulation.benchmark;
  const c = t.columns;
  return <div className="space-y-5" data-testid="benchmark-single-result"><div className="grid gap-3 md:grid-cols-5">{[[c.avgWait, seconds(result.metrics.averageWaitingTimeMs)], [c.p95Wait, seconds(result.metrics.p95WaitingTimeMs)], [c.avgLos, seconds(result.metrics.averageLengthOfStayMs)], [c.throughput, `${result.metrics.throughputPerSimHour.toFixed(1)}${t.perHour}`], [c.completed, `${result.metrics.completedPatientCount}/${result.patientCount}`]].map(([label, value]) => <Card key={label}><CardContent className="pt-5"><p className="text-xs text-slate-500">{label}</p><p className="mt-1 text-xl font-semibold">{value}</p></CardContent></Card>)}</div><div className="grid gap-5 lg:grid-cols-2"><Card><CardHeader><CardTitle>{t.roomStateTitle}</CardTitle></CardHeader><CardContent className="grid grid-cols-2 gap-3">{result.rooms.map((room) => <div key={room.roomId} className="rounded border p-3"><p className="font-medium">{room.roomId}</p><p className="text-xs text-slate-500">{room.serviceId} · {t.patientsServed(room.patientsServed)}</p><div className="mt-2 h-2 rounded bg-slate-100"><div className="h-full rounded bg-emerald-500" style={{ width: `${room.utilizationPct}%` }} /></div><p className="mt-1 text-xs text-slate-500">{t.utilization(room.utilizationPct.toFixed(1))}</p></div>)}</CardContent></Card><Card><CardHeader><CardTitle>{t.replayTitle}</CardTitle></CardHeader><CardContent><div className="max-h-80 space-y-1 overflow-y-auto font-mono text-xs">{result.events.slice(-20).map((event, i) => <div key={`${event.simTimeMs}-${i}`} className="grid grid-cols-[70px_70px_1fr] gap-2 border-b py-1"><span>{seconds(event.simTimeMs)}</span><span>{event.patientId}</span><span>{event.type} {event.serviceId} {event.roomId}</span></div>)}</div></CardContent></Card></div></div>;
}

export default function SimulationBenchmarkPage() {
  const [patientCount, setPatientCount] = useState(100), [workflow, setWorkflow] = useState<BenchmarkWorkflow>("SEQUENTIAL"), [processingProfile, setProcessingProfile] = useState<BenchmarkProcessingProfile>("HETEROGENEOUS"), [mode, setMode] = useState<"SINGLE" | "COMPARE">("SINGLE"), [algorithm, setAlgorithm] = useState<BenchmarkAlgorithm>("SYSTEM"), [algorithms, setAlgorithms] = useState<BenchmarkAlgorithm[]>(["SYSTEM", "SHORTEST_QUEUE", "ROUND_ROBIN"]), [seed, setSeed] = useState(20261002);
  const t = useT().simulation.benchmark;
  const single = useRunBenchmark(), compare = useCompareBenchmark(), legacy = useSimulationRuns();
  const pending = single.isPending || compare.isPending, error = single.error ?? compare.error;
  const toggle = (id: BenchmarkAlgorithm) => setAlgorithms((xs) => xs.includes(id) ? xs.filter((x) => x !== id) : [...xs, id]);
  const submit = () => { single.reset(); compare.reset(); const common = { patientCount, workflow, processingProfile, seed }; if (mode === "SINGLE") single.mutate({ ...common, algorithm }); else if (algorithms.length >= 2) compare.mutate({ ...common, algorithms }); };
  const invalid = patientCount < 1 || patientCount > 1000 || (mode === "COMPARE" && algorithms.length < 2);
  return <div className="space-y-6 p-6"><div><div className="flex items-center gap-2"><FlaskConical className="h-6 w-6 text-sky-600" /><h1 className="text-2xl font-semibold">{t.title}</h1></div><p className="mt-1 text-sm text-slate-500">{t.subtitle}</p></div>
    <Card><CardHeader><CardTitle>{t.scenarioTitle}</CardTitle></CardHeader><CardContent className="space-y-5"><div className="grid max-w-2xl gap-4 sm:grid-cols-2"><div><Label htmlFor="benchmark-patients">{t.patientsLabel}</Label><Input id="benchmark-patients" type="number" min={1} max={1000} value={patientCount} onChange={(e) => setPatientCount(Number(e.target.value))} /></div><div><Label htmlFor="benchmark-seed">{t.seedLabel}</Label><Input id="benchmark-seed" type="number" min={0} value={seed} onChange={(e) => setSeed(Number(e.target.value))} /></div></div><div><Label>{t.profileLabel}</Label><div className="mt-2 flex gap-5 text-sm"><label><input className="mr-2" type="radio" name="profile" checked={processingProfile === "HOMOGENEOUS"} onChange={() => setProcessingProfile("HOMOGENEOUS")} />{t.profiles.HOMOGENEOUS}</label><label><input className="mr-2" type="radio" name="profile" checked={processingProfile === "HETEROGENEOUS"} onChange={() => setProcessingProfile("HETEROGENEOUS")} />{t.profiles.HETEROGENEOUS}</label></div></div><div><Label>{t.workflowLabel}</Label><div className="mt-2 grid gap-3 md:grid-cols-3">{WORKFLOW_IDS.map((id) => <label key={id} className={`cursor-pointer rounded-lg border p-4 ${workflow === id ? "border-sky-500 bg-sky-50" : ""}`}><input className="mr-2" type="radio" name="workflow" checked={workflow === id} onChange={() => setWorkflow(id)} /><b>{t.workflows[id].label}</b><p className="mt-1 text-xs text-slate-500">{t.workflows[id].description}</p></label>)}</div></div><div><Label>{t.modeLabel}</Label><div className="mt-2 flex gap-5 text-sm"><label><input className="mr-2" type="radio" name="mode" checked={mode === "SINGLE"} onChange={() => setMode("SINGLE")} />{t.single}</label><label><input className="mr-2" type="radio" name="mode" checked={mode === "COMPARE"} onChange={() => setMode("COMPARE")} />{t.compare}</label></div></div>
      {mode === "SINGLE" ? <div className="max-w-lg"><Label htmlFor="benchmark-algorithm">{t.algorithmLabel}</Label><Select id="benchmark-algorithm" value={algorithm} onChange={(e) => setAlgorithm(e.target.value as BenchmarkAlgorithm)}>{ALGORITHM_IDS.map((id) => <option key={id} value={id}>{t.algorithms[id]}</option>)}</Select></div> : <div><Label>{t.algorithmsLabel}</Label><div className="mt-2 grid gap-2 md:grid-cols-2">{ALGORITHM_IDS.map((id) => <label key={id} className="rounded border p-3 text-sm"><input className="mr-2" type="checkbox" checked={algorithms.includes(id)} onChange={() => toggle(id)} />{t.algorithms[id]}</label>)}</div>{algorithms.length < 2 && <p className="mt-2 text-sm text-red-600">{t.selectTwo}</p>}</div>}
      <Button onClick={submit} disabled={invalid || pending} isLoading={pending}><Play className="h-4 w-4" />{mode === "SINGLE" ? t.run : t.compare}</Button>{error && <div role="alert" className="rounded bg-red-50 p-3 text-sm text-red-700">{t.failed}</div>}</CardContent></Card>
    <ScenarioStructure patientCount={patientCount} workflow={workflow} processingProfile={processingProfile} seed={seed} result={single.data ?? compare.data?.results[0]} />
    {single.data && <Single result={single.data} />}{compare.data && <Comparison results={compare.data.results} />}{!single.data && !compare.data && !pending && <Card><CardContent className="flex flex-col items-center py-12 text-slate-500"><BarChart3 className="mb-3 h-9 w-9" />{t.emptyState}</CardContent></Card>}
    <Card><CardHeader><CardTitle>{t.legacyTitle}</CardTitle></CardHeader><CardContent><p className="text-sm text-slate-600">{t.legacyBody(legacy.data?.length ?? 0)}</p>{legacy.data?.slice(0, 5).map((run) => <Link key={run.id} href={`/admin/simulation/${run.id}`} className="mt-2 block text-sm text-sky-700 hover:underline">{run.name} · {run.status}</Link>)}</CardContent></Card>
  </div>;
}

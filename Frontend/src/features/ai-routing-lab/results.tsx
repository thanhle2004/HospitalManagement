import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

import { resultMetrics, tradeoffSummary } from './result-metrics';

import { DecisionSummary } from './decision-summary';

import type { LabResult } from './api';

import { relativeChange, changeVerdict, numberLabel } from './presentation';



export function Results({ results, pairedRuntimeMs, initializationMs }: { results: LabResult[]; pairedRuntimeMs?: number; initializationMs?: number }) {

  const [baseline, research] = results;

  const rows = resultMetrics;

  return <Card><CardHeader><CardTitle>Paired results — descriptive demonstration</CardTitle></CardHeader><CardContent className="space-y-5">

    <p className="text-sm text-slate-600">Single paired scenario — descriptive demonstration only. No statistical superiority claim. Change = (research − SYSTEM) / SYSTEM × 100%. Waiting and LOS: lower is better. Throughput: higher is better. Utilization: descriptive only.</p>

    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{rows.slice(0, 4).map(row => <div key={row.label} className="rounded-lg border bg-slate-50 p-4"><p className="text-xs text-slate-500">Research {row.label}</p><p className="mt-1 text-xl font-semibold">{numberLabel(row.get(research), row.unit)}</p><p className="mt-1 text-xs">SYSTEM {numberLabel(row.get(baseline), row.unit)}</p><p className={`mt-2 text-xs ${changeVerdict(relativeChange(row.get(baseline), row.get(research)), row.lower) === 'Improvement' ? 'text-emerald-700' : changeVerdict(relativeChange(row.get(baseline), row.get(research)), row.lower) === 'Degradation' ? 'text-red-700' : 'text-slate-600'}`}>Difference: {numberLabel(row.get(research)! - row.get(baseline)!, row.unit)}  -  {numberLabel(relativeChange(row.get(baseline), row.get(research)), '%', 3)}  -  {changeVerdict(relativeChange(row.get(baseline), row.get(research)), row.lower)}</p></div>)}</div>

    <section aria-label="Performance Tradeoffs" className="rounded border bg-slate-50 p-4"><h3 className="font-semibold">Performance Tradeoffs</h3><p className="mt-2 text-sm first-letter:uppercase">{tradeoffSummary(baseline, research)}</p></section>

    <div className="grid gap-5 lg:grid-cols-2">{rows.slice(0, 2).map(row => {

      const max = Math.max(1, ...results.map(r => row.get(r) ?? 0));

      return <figure key={row.label} aria-label={`${row.label} comparison`} className="space-y-3 rounded border p-4"><figcaption className="font-medium">{row.label}  -  linear scale starting at zero</figcaption>{results.map(result => <div key={result.policyId} className="space-y-1 text-xs"><div className="flex flex-wrap justify-between gap-2"><span>{result.policyId}</span><span>{numberLabel(row.get(result), row.unit)}</span></div><div className="h-5 rounded bg-slate-100"><div className={`h-5 rounded ${result.policyId === 'SYSTEM' ? 'bg-slate-400' : 'bg-sky-600'}`} style={{ width: `${(row.get(result) ?? 0) / max * 100}%` }} /></div></div>)}<p className="text-xs">0 s origin  -  Change {numberLabel(relativeChange(row.get(baseline), row.get(research)), '%', 3)}  -  {changeVerdict(relativeChange(row.get(baseline), row.get(research)), true)}</p></figure>;

    })}</div>

    <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr>{['Metric', 'SYSTEM', research.policyId, 'Absolute difference', 'Change'].map(x => <th key={x} className="p-3">{x}</th>)}</tr></thead><tbody>{rows.map(row => {

      const b = row.get(baseline), r = row.get(research), delta = b === null || r === null ? null : r - b;

      const change = relativeChange(b, r), verdict = changeVerdict(change, row.lower);

      return <tr className="border-t" key={row.label}><th scope="row" className="p-3 font-medium">{row.label}</th><td className="p-3 whitespace-nowrap">{numberLabel(b, row.unit, row.digits)}</td><td className="p-3 whitespace-nowrap">{numberLabel(r, row.unit, row.digits)}</td><td className="p-3 whitespace-nowrap">{numberLabel(delta, row.unit, row.digits)}</td><td className={`p-3 ${verdict === 'Improvement' ? 'text-emerald-700' : verdict === 'Degradation' ? 'text-red-700' : 'text-slate-600'}`}>{change === null ? `N/A${b === 0 ? ' — SYSTEM is zero' : ''}` : `${change > 0 ? '+' : ''}${change.toFixed(3)}% · ${verdict}`}</td></tr>;

    })}</tbody></table></div>

    <DecisionSummary diagnostics={research.diagnostics} policyId={research.policyId} />

    <p className="text-xs text-slate-500">Physical waiting = service start − room queue entry. Utilization is descriptive; higher utilization alone is not evidence of better routing.</p>

    <div className="rounded border p-3 text-xs text-slate-600">Model initialization: {numberLabel(initializationMs ?? null, ' ms')} · Total paired wall time including initialization: {numberLabel(pairedRuntimeMs ?? null, ' ms')}. Per-trajectory execution includes simulator work, diagnostics and Python IPC waits, but excludes model initialization. Neural latency measures Python request processing; planning latency measures the existing planner call. Total paired wall time includes scenario generation, model loading/probes, both trajectories and parameter verification; it excludes job queue/HTTP time. These are host-dependent computational measurements, not simulated hospital time.</div>

  </CardContent></Card>;

}

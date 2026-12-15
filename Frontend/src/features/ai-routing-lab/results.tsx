import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

import { resultMetrics, tradeoffDirections } from './result-metrics';
import { useT } from '@/i18n/provider';

import { DecisionSummary } from './decision-summary';

import type { LabResult } from './api';

import { relativeChange, changeVerdict, numberLabel } from './presentation';



export function Results({ results, pairedRuntimeMs, initializationMs }: { results: LabResult[]; pairedRuntimeMs?: number; initializationMs?: number }) {

  const t = useT().aiLab.results;
  const [baseline, research] = results;
  const label = (value: string) => (t.metrics as Record<string, string>)[value] ?? value;
  const verdictLabel = (value: string) => (t.verdicts as Record<string, string>)[value] ?? value;
  const unit = (value: string) => value === ' patients/h' ? t.patientsPerHour : value;
  const directions = tradeoffDirections(baseline, research);

  const rows = resultMetrics;

  return <Card><CardHeader><CardTitle>{t.title}</CardTitle></CardHeader><CardContent className="space-y-5">

    <p className="text-sm text-slate-600">{t.intro}</p>

    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{rows.slice(0, 4).map(row => <div key={row.label} className="rounded-lg border bg-slate-50 p-4"><p className="text-xs text-slate-500">{t.research(label(row.label))}</p><p className="mt-1 text-xl font-semibold">{numberLabel(row.get(research), unit(row.unit))}</p><p className="mt-1 text-xs">SYSTEM {numberLabel(row.get(baseline), unit(row.unit))}</p><p className={`mt-2 text-xs ${changeVerdict(relativeChange(row.get(baseline), row.get(research)), row.lower) === 'Improvement' ? 'text-emerald-700' : changeVerdict(relativeChange(row.get(baseline), row.get(research)), row.lower) === 'Degradation' ? 'text-red-700' : 'text-slate-600'}`}>{t.difference} {numberLabel(row.get(research)! - row.get(baseline)!, unit(row.unit))}  -  {numberLabel(relativeChange(row.get(baseline), row.get(research)), '%', 3)}  -  {verdictLabel(changeVerdict(relativeChange(row.get(baseline), row.get(research)), row.lower))}</p></div>)}</div>

    <section aria-label={t.tradeoffs} className="rounded border bg-slate-50 p-4"><h3 className="font-semibold">{t.tradeoffs}</h3><p className="mt-2 text-sm first-letter:uppercase">{directions ? t.tradeoff(t.directions[directions.mean], t.directions[directions.p95]) : t.noDifference}</p></section>

    <div className="grid gap-5 lg:grid-cols-2">{rows.slice(0, 2).map(row => {

      const max = Math.max(1, ...results.map(r => row.get(r) ?? 0));

      return <figure key={row.label} aria-label={t.figureLabel(label(row.label))} className="space-y-3 rounded border p-4"><figcaption className="font-medium">{t.figureCaption(label(row.label))}</figcaption>{results.map(result => <div key={result.policyId} className="space-y-1 text-xs"><div className="flex flex-wrap justify-between gap-2"><span>{result.policyId}</span><span>{numberLabel(row.get(result), unit(row.unit))}</span></div><div className="h-5 rounded bg-slate-100"><div className={`h-5 rounded ${result.policyId === 'SYSTEM' ? 'bg-slate-400' : 'bg-sky-600'}`} style={{ width: `${(row.get(result) ?? 0) / max * 100}%` }} /></div></div>)}<p className="text-xs">{t.origin} {numberLabel(relativeChange(row.get(baseline), row.get(research)), '%', 3)}  -  {verdictLabel(changeVerdict(relativeChange(row.get(baseline), row.get(research)), true))}</p></figure>;

    })}</div>

    <div className="max-h-[60dvh] overflow-auto"><table className="w-full text-left text-sm"><thead className="sticky top-0 z-10 bg-slate-50"><tr>{[t.columns.metric, 'SYSTEM', research.policyId, t.columns.absolute, t.columns.change].map(x => <th key={x} className="p-3">{x}</th>)}</tr></thead><tbody>{rows.map(row => {

      const b = row.get(baseline), r = row.get(research), delta = b === null || r === null ? null : r - b;

      const change = relativeChange(b, r), verdict = changeVerdict(change, row.lower);

      return <tr className="border-t" key={row.label}><th scope="row" className="p-3 font-medium">{label(row.label)}</th><td className="p-3 whitespace-nowrap">{numberLabel(b, unit(row.unit), row.digits)}</td><td className="p-3 whitespace-nowrap">{numberLabel(r, unit(row.unit), row.digits)}</td><td className="p-3 whitespace-nowrap">{numberLabel(delta, unit(row.unit), row.digits)}</td><td className={`p-3 ${verdict === 'Improvement' ? 'text-emerald-700' : verdict === 'Degradation' ? 'text-red-700' : 'text-slate-600'}`}>{change === null ? `N/A${b === 0 ? t.systemZero : ''}` : `${change > 0 ? '+' : ''}${change.toFixed(3)}% · ${verdictLabel(verdict)}`}</td></tr>;

    })}</tbody></table></div>

    <DecisionSummary diagnostics={research.diagnostics} policyId={research.policyId} />

    <p className="text-xs text-slate-500">{t.physicalNote}</p>

    <div className="rounded border p-3 text-xs text-slate-600">{t.runtime(numberLabel(initializationMs ?? null, ' ms'), numberLabel(pairedRuntimeMs ?? null, ' ms'))}</div>

  </CardContent></Card>;

}

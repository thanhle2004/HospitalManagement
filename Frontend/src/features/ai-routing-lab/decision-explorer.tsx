import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { labApi } from './api';
import { numberLabel } from './presentation';
import { presentError } from '@/i18n/errors';
import { useT } from '@/i18n/provider';

export function DecisionExplorer({ runId }: { runId: string }) {
  const all = useT();
  const t = all.aiLab.explorer;
  const action = (value?: { visitStepId: string; roomId: string }) => value ? `${value.visitStepId} → ${value.roomId}` : t.notRecorded;
  const [offset, setOffset] = useState(0), [filter, setFilter] = useState('all'), [trajectory, setTrajectory] = useState('all');
  const decisions = useQuery({ queryKey: ['ai-lab-decisions', runId, offset, filter, trajectory], queryFn: () => labApi.decisions(runId, offset, filter, trajectory), retry: false });
  const total = decisions.data?.total ?? 0;
  return <Card><CardHeader><CardTitle>{t.title}</CardTitle></CardHeader><CardContent className="space-y-4">
    <p className="text-sm text-slate-600">{t.intro}</p>
    <div className="grid gap-3 sm:grid-cols-2"><div><Label htmlFor="decision-filter">{t.filter}</Label><Select id="decision-filter" value={filter} onChange={e => { setFilter(e.target.value); setOffset(0); }}><option value="all">{t.filters.all}</option><option value="agreement">{t.filters.agreement}</option><option value="disagreement">{t.filters.disagreement}</option><option value="fallback">{t.filters.fallback}</option><option value="invalid">{t.filters.invalid}</option><option value="missing">{t.filters.missing}</option></Select></div><div><Label htmlFor="decision-trajectory">{t.trajectory}</Label><Select id="decision-trajectory" value={trajectory} onChange={e => { setTrajectory(e.target.value); setOffset(0); }}><option value="all">{t.trajectories.all}</option><option value="research">{t.trajectories.research}</option><option value="system">{t.trajectories.system}</option></Select></div></div>
    {decisions.isPending && <p role="status">{t.loading}</p>}
    {decisions.error && <div role="alert">{presentError(decisions.error, decisions.error.message, all)}<Button variant="outline" onClick={() => void decisions.refetch()}>{t.retry}</Button></div>}
    {!decisions.isPending && !decisions.error && total === 0 && <p className="rounded border p-4 text-sm text-slate-600">{t.empty}</p>}
    {decisions.data?.rows.map(row => {
      const selected = row.candidates.find(c => c.visitStepId === row.selectedAction.visitStepId && c.roomId === row.selectedAction.roomId);
      return <details key={`${row.trajectory}-${row.index}`} className="rounded border p-3 text-sm"><summary className="cursor-pointer">{row.trajectory} #{row.index + 1} · {numberLabel(row.simTimeMs / 1000, ' s')} · {row.patientId} · {row.trajectory === 'SYSTEM' ? t.actualState : typeof row.agrees !== 'boolean' ? t.agreementUnavailable : row.agrees ? t.agrees : t.differs}</summary><div className="mt-3 space-y-2 break-words">
        <p>{t.ready} {row.readySteps.join(', ')}</p><p>{t.selected} {action(row.selectedAction)}</p><p>{t.selectedEta} {numberLabel(selected?.estimatedWaitSeconds ?? null, ' s')}</p><p>{row.trajectory === 'SYSTEM' ? t.actualAction : t.counterfactual}: {action(row.systemOnCurrentState)}</p><p>{t.mask} {row.maskValid ? t.valid : t.invalid} · {t.aiLatency} {numberLabel(row.inferenceLatencyMs, ' ms')}</p>
        <p>{t.planningLatency} {numberLabel(row.planningLatencyMs ?? null, ' ms')}</p><p className="break-all">{t.stateHash} {row.observableStateHash ?? t.notRecorded}</p><p>{t.reason} {row.diagnostics?.reason ?? t.notRecorded}</p>
        {row.diagnostics?.conditionRule && <p>{row.diagnostics.conditionRule}</p>}
        {row.diagnostics?.scoreMeaning && <p>{row.diagnostics.scoreMeaning}. {t.threshold} {numberLabel(row.diagnostics.thresholdMs ?? null, ' ms')}; {t.acceptance}</p>}
        {row.diagnostics?.candidateScores?.map(score => <p key={score.index}>{t.alternative} {action(score.action)} · {t.learnedDelta} {numberLabel(score.valueSeconds, ' s', 4)}</p>)}
        {row.diagnostics && <details><summary>{t.diagnostics}</summary><pre className="max-h-60 overflow-auto whitespace-pre-wrap break-all text-xs">{JSON.stringify(row.diagnostics, null, 2)}</pre></details>}
        {row.observation && <details><summary>{t.observation}</summary><pre className="max-h-60 overflow-auto whitespace-pre-wrap break-all text-xs">{JSON.stringify(row.observation, null, 2)}</pre></details>}
        <p className="font-medium">{t.candidates}</p><ul className="space-y-1">{row.candidates.map(candidate => <li key={action(candidate)}>{action(candidate)} · {t.estimatedWait} {numberLabel(candidate.estimatedWaitSeconds, ' s')}</li>)}</ul>
      </div></details>;
    })}
    <div className="flex flex-wrap items-center gap-3"><Button variant="outline" disabled={offset === 0 || decisions.isFetching} onClick={() => setOffset(Math.max(0, offset - 20))}>{t.previous}</Button><span className="text-sm">{t.range(total ? offset + 1 : 0, offset + (decisions.data?.rows.length ?? 0), total)}</span><Button variant="outline" disabled={offset + 20 >= total || decisions.isFetching} onClick={() => setOffset(offset + 20)}>{t.next}</Button></div>
  </CardContent></Card>;
}

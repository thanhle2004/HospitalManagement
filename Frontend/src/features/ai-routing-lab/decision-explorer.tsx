import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { labApi } from './api';
import { numberLabel } from './presentation';

const action = (value?: { visitStepId: string; roomId: string }) => value ? `${value.visitStepId} → ${value.roomId}` : 'N/A — not recorded';
export function DecisionExplorer({ runId }: { runId: string }) {
  const [offset, setOffset] = useState(0), [filter, setFilter] = useState('all'), [trajectory, setTrajectory] = useState('all');
  const decisions = useQuery({ queryKey: ['ai-lab-decisions', runId, offset, filter, trajectory], queryFn: () => labApi.decisions(runId, offset, filter, trajectory), retry: false });
  const total = decisions.data?.total ?? 0;
  return <Card><CardHeader><CardTitle>Decision Explorer</CardTitle></CardHeader><CardContent className="space-y-4">
    <p className="text-sm text-slate-600">First 100 decisions from each independent trajectory. Counterfactual SYSTEM on AI state evaluates the exact same observable state as the research policy. Actual SYSTEM trajectory decisions come from a separately evolved hospital state. Agreement filters apply only to research-state decisions. Summary counters cover the entire completed research trajectory.</p>
    <div className="grid gap-3 sm:grid-cols-2"><div><Label htmlFor="decision-filter">Decision filter</Label><Select id="decision-filter" value={filter} onChange={e => { setFilter(e.target.value); setOffset(0); }}><option value="all">All decisions</option><option value="agreement">AI and SYSTEM agreement</option><option value="disagreement">AI and SYSTEM disagreement</option><option value="fallback">Explicit fallback / SYSTEM retention</option><option value="invalid">Invalid actions</option><option value="missing">Missing diagnostics</option></Select></div><div><Label htmlFor="decision-trajectory">Trajectory</Label><Select id="decision-trajectory" value={trajectory} onChange={e => { setTrajectory(e.target.value); setOffset(0); }}><option value="all">Both independent trajectories</option><option value="research">Research trajectory / AI state</option><option value="system">Actual SYSTEM trajectory</option></Select></div></div>
    {decisions.isPending && <p role="status">Loading sampled decisions…</p>}
    {decisions.error && <div role="alert">{decisions.error.message}<Button variant="outline" onClick={() => void decisions.refetch()}>Retry decisions</Button></div>}
    {!decisions.isPending && !decisions.error && total === 0 && <p className="rounded border p-4 text-sm text-slate-600">No sampled decisions match this filter. Successful runs contain validated actions; failures appear in run status. Missing historical diagnostics are unavailable, not evidence of zero events.</p>}
    {decisions.data?.rows.map(row => {
      const selected = row.candidates.find(c => c.visitStepId === row.selectedAction.visitStepId && c.roomId === row.selectedAction.roomId);
      return <details key={`${row.trajectory}-${row.index}`} className="rounded border p-3 text-sm"><summary className="cursor-pointer">{row.trajectory} #{row.index + 1} · {numberLabel(row.simTimeMs / 1000, ' s')} · {row.patientId} · {row.trajectory === 'SYSTEM' ? 'Actual SYSTEM state' : typeof row.agrees !== 'boolean' ? 'Agreement unavailable' : row.agrees ? 'Agrees' : 'Differs'}</summary><div className="mt-3 space-y-2 break-words">
        <p>READY: {row.readySteps.join(', ')}</p><p>Selected: {action(row.selectedAction)}</p><p>Selected candidate ETA (estimated queue wait): {numberLabel(selected?.estimatedWaitSeconds ?? null, ' s')}</p><p>{row.trajectory === 'SYSTEM' ? 'Actual SYSTEM trajectory action' : 'Counterfactual SYSTEM on research current state'}: {action(row.systemOnCurrentState)}</p><p>Valid-action mask: {row.maskValid ? 'Valid' : 'INVALID'} · AI latency: {numberLabel(row.inferenceLatencyMs, ' ms')}</p>
        <p>Planning latency: {numberLabel(row.planningLatencyMs ?? null, ' ms')}</p><p className="break-all">Observable state SHA-256: {row.observableStateHash ?? 'N/A — not recorded'}</p><p>Decision reason: {row.diagnostics?.reason ?? 'N/A — not recorded'}</p>
        {row.diagnostics?.conditionRule && <p>{row.diagnostics.conditionRule}</p>}
        {row.diagnostics?.scoreMeaning && <p>{row.diagnostics.scoreMeaning}. Saved threshold: {numberLabel(row.diagnostics.thresholdMs ?? null, ' ms')}; acceptance requires score × 1000 &lt; −threshold.</p>}
        {row.diagnostics?.candidateScores?.map(score => <p key={score.index}>Alternative {action(score.action)} · learned delta {numberLabel(score.valueSeconds, ' s', 4)}</p>)}
        {row.diagnostics && <details><summary>Recorded policy diagnostics</summary><pre className="max-h-60 overflow-auto whitespace-pre-wrap break-all text-xs">{JSON.stringify(row.diagnostics, null, 2)}</pre></details>}
        {row.observation && <details><summary>Recorded observable hospital state</summary><pre className="max-h-60 overflow-auto whitespace-pre-wrap break-all text-xs">{JSON.stringify(row.observation, null, 2)}</pre></details>}
        <p className="font-medium">Eligible room / READY-step candidate actions</p><ul className="space-y-1">{row.candidates.map(candidate => <li key={action(candidate)}>{action(candidate)} · Estimated wait: {numberLabel(candidate.estimatedWaitSeconds, ' s')}</li>)}</ul>
      </div></details>;
    })}
    <div className="flex flex-wrap items-center gap-3"><Button variant="outline" disabled={offset === 0 || decisions.isFetching} onClick={() => setOffset(Math.max(0, offset - 20))}>Previous</Button><span className="text-sm">{total ? offset + 1 : 0}–{offset + (decisions.data?.rows.length ?? 0)} of {total} matching sampled decisions</span><Button variant="outline" disabled={offset + 20 >= total || decisions.isFetching} onClick={() => setOffset(offset + 20)}>Next</Button></div>
  </CardContent></Card>;
}

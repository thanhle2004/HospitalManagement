"use client";

import { useRef, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BrainCircuit, Play, Square } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Results } from '@/features/ai-routing-lab/results';
import { DecisionExplorer } from '@/features/ai-routing-lab/decision-explorer';
import { ResearchReport, ReportHighlights } from '@/features/ai-routing-lab/research-report';
import { useRunLocation, setRunLocation, useBrowserOnline } from '@/features/ai-routing-lab/run-location';
import { labApi, type LabConfig, type LabHistory, type LabPolicy } from '@/features/ai-routing-lab/api';
import { presentError } from '@/i18n/errors';
import { useT } from '@/i18n/provider';

// Tab ids stay English (they also build element ids); only their labels are localized.
const TAB_KEYS = { 'Live Simulation': 'live', Models: 'models', 'Research History': 'history' } as const;


const DEFAULT_CONFIG: LabConfig = { policyId: 'CANDIDATE_PPO', baseline: 'SYSTEM', patientCount: 20, seed: 90_000_001, workflow: 'INDEPENDENT', processingProfile: 'HETEROGENEOUS', roomAllocation: 'BALANCED' };
function PolicyDetails({ policy }: { policy: LabPolicy }) {
  const t = useT().aiLab.policy;
  const f = t.fields;
  return <div className="space-y-3 text-sm"><p>{policy.description}</p><div className="grid gap-3 md:grid-cols-2">
    {Object.entries({ [f.category]: `${policy.category} · ${policy.phase}`, [f.readiness]: `${policy.availability}${policy.readinessRefreshing ? t.backgroundRecheck : ''}`, [f.unavailableReason]: policy.unavailableReason ?? t.none, [f.validation]: policy.historicalVerdict, [f.architecture]: policy.architecture ?? t.notVerified, [f.trainingStatus]: policy.training?.status ?? (policy.trainingRequirement ? t.notRecorded : t.notRequired), [f.checkpointId]: policy.checkpointId ?? t.notRequired, [f.checkpointHash]: policy.checkpointHash ?? t.untilLoad, [f.steps]: policy.training?.steps ?? t.unavailable, [f.episodes]: policy.training?.episodes ?? t.unavailable, [f.epochs]: policy.training?.epochs ?? t.unavailable, [f.reward]: policy.training?.meanReward ?? t.unavailable, [f.observation]: policy.observationSchema, [f.action]: policy.actionSpace, [f.normalization]: policy.normalization, [f.dependencies]: policy.runtimeDependency }).map(([label, value]) => <div key={label} className="min-w-0 rounded border p-3"><dt className="text-xs text-slate-500">{label}</dt><dd className="mt-1 break-words">{value}</dd></div>)}
  </div><p><b>{t.supported}</b> {policy.supportedConfigurations}</p><p className="text-slate-500">{policy.knownLimitations}</p>{policy.trainingHistory ? <details><summary className="cursor-pointer font-medium">{t.historyTitle}</summary><p className="my-2 text-xs text-slate-500">{policy.trainingHistory.source} · {policy.trainingHistory.rewardMeaning} · {t.sampledRows}</p><div className="max-h-72 overflow-auto"><table className="w-full text-left text-xs"><thead className="sticky top-0 z-10 bg-slate-50"><tr>{[t.columns.steps, t.columns.epoch, t.columns.reward, t.columns.trainingLoss, t.columns.validationLoss].map(x => <th className="p-2" key={x}>{x}</th>)}</tr></thead><tbody>{policy.trainingHistory.rows.map((row, index) => <tr className="border-t" key={index}>{[row.step, row.epoch, row.reward, row.trainingLoss, row.validationLoss].map((value, i) => <td className="p-2" key={i}>{value === null ? t.notRecorded : value.toFixed(3)}</td>)}</tr>)}</tbody></table></div></details> : policy.trainingRequirement && <p>{t.historyUnavailable}</p>}</div>;
}

function ResearchFindings({ history }: { history: LabHistory }) {
  const t = useT().aiLab.findings;
  const na = t.unavailable;
  const data = (suffix: string) => history.artifacts.find(a => a.source.endsWith(suffix))?.data;
  const development = data('/development-scenario-manifest.json'), confirmation = data('/confirmation-scenario-manifest.frozen.json');
  const integrity = data('/development-integrity.json') as { runs?: number } | undefined;
  const analysis = data('/development-analysis.json') as Record<string, { relativeMeanWaitPct?: number; eligible?: boolean }> | undefined;
  const confirmationStatus = data('/confirmation-results.json') as { status?: string; authorized?: boolean; reason?: string } | undefined;
  return <Card><CardHeader><CardTitle>{t.title}</CardTitle></CardHeader><CardContent className="space-y-3 text-sm"><p>{t.scenarios(String(Array.isArray(development) ? development.length : na), String(integrity?.runs ?? na))}</p>{analysis && Object.entries(analysis).map(([id, value]) => <p key={id}>{t.meanChange(id, value.relativeMeanWaitPct?.toFixed(6) ?? na, value.eligible === undefined ? na : value.eligible ? t.passed : t.notPassed)}</p>)}<p>{t.confirmation(confirmationStatus?.status ?? na, confirmationStatus?.authorized === undefined ? na : confirmationStatus.authorized ? t.yes : t.no, String(Array.isArray(confirmation) ? confirmation.length : na))}</p>{confirmationStatus?.reason && <p>{confirmationStatus.reason}</p>}<p className="text-xs text-slate-500">{t.note}</p></CardContent></Card>;
}

export default function AiRoutingLabPage() {
  const all = useT();
  const t = all.aiLab;
  // Display labels only; option values stay the machine-readable enum sent in the payload.
  const bench = all.simulation.benchmark;
  const [tab, setTab] = useState<keyof typeof TAB_KEYS>('Live Simulation');
  const runId = useRunLocation();
  const online = useBrowserOnline();
  const submitLock = useRef(false);
  const [draft, setConfig] = useState<LabConfig | null>(null);
  const client = useQueryClient();
  const policies = useQuery({ queryKey: ['ai-lab-policies'], queryFn: labApi.policies, staleTime: 60_000, refetchInterval: query => query.state.data?.some(policy => policy.availability === 'Checking readiness' || policy.readinessRefreshing) ? 2000 : false, retry: false });
  const history = useQuery({ queryKey: ['ai-lab-history'], queryFn: labApi.history, enabled: tab === 'Research History', retry: false });
  const run = useQuery({ queryKey: ['ai-lab-run', runId], queryFn: () => labApi.status(runId!), enabled: Boolean(runId), refetchInterval: query => query.state.data?.status === 'RUNNING' || !query.state.data ? 750 : false, retry: false });
  const results = useQuery({ queryKey: ['ai-lab-results', runId], queryFn: () => labApi.results(runId!), enabled: run.data?.status === 'COMPLETED', retry: false });
  const start = useMutation({ mutationFn: labApi.start, onSuccess: ({ id }) => { setRunLocation(id); } });
  const cancel = useMutation({ mutationFn: () => labApi.cancel(runId!), onSuccess: () => client.invalidateQueries({ queryKey: ['ai-lab-run', runId] }) });
  const config = run.data?.status === 'RUNNING' ? run.data.config ?? draft ?? DEFAULT_CONFIG : draft ?? run.data?.config ?? DEFAULT_CONFIG;
  const trackingUnknown = Boolean(runId) && (run.isPending || run.isError);
  const selected = policies.data?.find(p => p.policyId === config.policyId);
  const busy = !online || start.isPending || cancel.isPending || trackingUnknown || run.data?.status === 'RUNNING';
  const displayStatus = !online ? t.status.interrupted : cancel.isPending ? t.status.cancelling : start.isPending ? t.status.starting : run.isError ? t.status.interrupted : trackingUnknown ? t.status.checkingSaved : run.data?.status ?? t.status.ready;
  const progress = online && !run.isError && Number.isFinite(run.data?.progress.fraction) ? run.data?.progress.fraction : undefined;
  const error = policies.error ?? history.error ?? run.error ?? results.error ?? start.error ?? cancel.error;
  const valid = Number.isInteger(config.patientCount) && config.patientCount >= 1 && config.patientCount <= 200 && Number.isInteger(config.seed) && config.seed >= 90_000_000 && config.seed <= 99_999_999;
  return <main className="space-y-6 p-6"><header><div className="flex items-center gap-2"><BrainCircuit className="h-6 w-6 text-sky-600" /><h1 className="text-2xl font-semibold">{t.title}</h1></div><p className="mt-2 text-sm text-slate-500">{t.subtitle}</p><Link href="/admin/simulation" className="mt-2 inline-block text-sm text-sky-700 hover:underline">{t.benchmarkLink}</Link></header>
    <div role="tablist" aria-label={t.tablistLabel} className="flex flex-wrap gap-2" onKeyDown={event => { const tabs = Object.keys(TAB_KEYS) as (keyof typeof TAB_KEYS)[]; const index = tabs.indexOf(tab); const next = event.key === 'ArrowRight' ? tabs[(index + 1) % 3] : event.key === 'ArrowLeft' ? tabs[(index + 2) % 3] : event.key === 'Home' ? tabs[0] : event.key === 'End' ? tabs[2] : null; if (next) { event.preventDefault(); setTab(next); document.getElementById(`tab-${next.replaceAll(' ', '-')}`)?.focus(); } }}>{(Object.keys(TAB_KEYS) as (keyof typeof TAB_KEYS)[]).map(name => <Button key={name} role="tab" tabIndex={tab === name ? 0 : -1} aria-selected={tab === name} aria-controls={`panel-${name.replaceAll(' ', '-')}`} id={`tab-${name.replaceAll(' ', '-')}`} variant={tab === name ? 'default' : 'outline'} onClick={() => setTab(name)}>{t.tabs[TAB_KEYS[name]]}</Button>)}</div>
    {error && <div role="alert" className="rounded border border-red-200 bg-red-50 p-4 text-sm text-red-700">{presentError(error, error.message, all)}<Button variant="outline" className="ml-3" onClick={() => { void policies.refetch(); if (runId) { void run.refetch(); void results.refetch(); } if (tab === 'Research History') void history.refetch(); }}>{t.retryLoading}</Button></div>}
    {policies.isPending && <p role="status">{t.checkingModels}</p>}
    {tab === 'Research History' && history.data && <ResearchFindings history={history.data} />}
    <section role="tabpanel" id={`panel-${tab.replaceAll(' ', '-')}`} aria-labelledby={`tab-${tab.replaceAll(' ', '-')}`}>
    {tab === 'Live Simulation' && <div className="space-y-6"><Card><CardHeader><CardTitle>{t.config.title}</CardTitle></CardHeader><CardContent className="space-y-5"><div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      <div><Label htmlFor="lab-policy">{t.config.policy}</Label><Select id="lab-policy" value={config.policyId} disabled={busy} onChange={e => setConfig({ ...config, policyId: e.target.value })}>{[true, false].map(learned => <optgroup key={String(learned)} label={learned ? t.config.learned : t.config.nonLearning}>{policies.data?.filter(p => p.trainingRequirement === learned).map(p => <option key={p.policyId} value={p.policyId}>{p.displayName}{!p.available ? ` — ${p.availability}` : ''}</option>)}</optgroup>)}</Select></div>
      <div><Label htmlFor="lab-baseline">{t.config.baseline}</Label><Select id="lab-baseline" value="SYSTEM" disabled><option>SYSTEM</option></Select></div>
      <div><Label htmlFor="lab-patients">{t.config.patients}</Label><Input id="lab-patients" type="number" min={1} max={200} disabled={busy} value={config.patientCount} onChange={e => setConfig({ ...config, patientCount: Number(e.target.value) })} /></div>
      <div><Label htmlFor="lab-seed">{t.config.seed}</Label><Input id="lab-seed" type="number" min={90000000} max={99999999} disabled={busy} value={config.seed} onChange={e => setConfig({ ...config, seed: Number(e.target.value) })} /></div>
      <div><Label htmlFor="lab-workflow">{t.config.workflow}</Label><Select id="lab-workflow" value={config.workflow} disabled={busy} onChange={e => setConfig({ ...config, workflow: e.target.value as LabConfig['workflow'] })}>{(['INDEPENDENT', 'SEQUENTIAL', 'PARTIAL'] as const).map(v => <option key={v} value={v}>{bench.workflows[v].label}</option>)}</Select></div>
      <div><Label htmlFor="lab-profile">{t.config.profile}</Label><Select id="lab-profile" value={config.processingProfile} disabled={busy} onChange={e => setConfig({ ...config, processingProfile: e.target.value as LabConfig['processingProfile'] })}>{(['HOMOGENEOUS', 'HETEROGENEOUS'] as const).map(v => <option key={v} value={v}>{bench.profiles[v]}</option>)}</Select></div>
      <div><Label htmlFor="lab-rooms">{t.config.rooms}</Label><Select id="lab-rooms" value={config.roomAllocation} disabled={busy} onChange={e => setConfig({ ...config, roomAllocation: e.target.value as LabConfig['roomAllocation'] })}><option value="BALANCED">{t.config.balanced}</option><option value="UNEVEN">{t.config.uneven}</option></Select></div>
    </div><p className="text-sm text-slate-500">{t.config.note}</p>
    {selected && <details className="rounded border p-4" open={!selected.available}><summary className="cursor-pointer font-medium">{selected.displayName} · {selected.availability}</summary><div className="mt-4"><PolicyDetails policy={selected} /></div></details>}
    <div className="flex gap-3"><Button onClick={() => { if (submitLock.current) return; submitLock.current = true; start.mutate(config, { onSettled: () => { submitLock.current = false; } }); }} disabled={busy || !valid || !selected?.available} isLoading={start.isPending}><Play className="h-4 w-4" />{t.config.start}</Button>{run.data?.status === 'RUNNING' && <Button variant="outline" onClick={() => cancel.mutate()} disabled={cancel.isPending}><Square className="h-4 w-4" />{cancel.isPending ? t.config.cancelling : t.config.cancel}</Button>}</div></CardContent></Card>
    {!run.data && <p role="status" className="text-sm text-slate-600">{displayStatus}</p>}
    {run.data && <Card><CardContent className="space-y-3 pt-5"><p role="status">{displayStatus} · {run.data.progress.trajectory}{progress !== undefined ? ` · ${Math.round(progress * 100)}%` : ''}</p>{online && <progress aria-label={t.run.progressLabel} className="w-full" max={1} value={progress} />}{run.data.error && <p role="alert" className="text-red-700">{run.data.error} · {t.run.invalidActions(run.data.invalidActions)}</p>}<details><summary className="cursor-pointer text-sm">{t.run.reproducibility}</summary><pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap text-xs">{JSON.stringify(run.data, null, 2)}</pre></details></CardContent></Card>}
    {results.data?.result && <Results results={results.data.result.results} pairedRuntimeMs={results.data.result.totalPairedRuntimeMs} initializationMs={results.data.result.checkpoint?.initializationMs} />}
    {runId && run.data?.status === 'COMPLETED' && <DecisionExplorer key={runId} runId={runId} />}
    </div>}
    {tab === 'Models' && <div className="space-y-5"><Card><CardContent className="space-y-2 pt-5 text-sm"><p><b>{t.models.trainingTerm}</b>{t.models.trainingBody}</p><p><b>{t.models.inferenceTerm}</b>{t.models.inferenceBody}</p><p>{t.models.curves}</p></CardContent></Card>{policies.data?.filter(p => p.trainingRequirement).map(policy => <Card key={policy.policyId}><CardHeader><CardTitle>{policy.displayName}</CardTitle></CardHeader><CardContent><PolicyDetails policy={policy} /></CardContent></Card>)}</div>}
    {tab === 'Research History' && <div className="space-y-5">{history.isPending && <p role="status">{t.history.loading}</p>}{history.data && <>{history.data.availability && history.data.availability.status !== 'AVAILABLE' && <div role="status" className={`rounded border p-4 text-sm ${history.data.availability.status === 'LOAD_FAILED' ? 'border-red-200 bg-red-50 text-red-700' : 'border-amber-200 bg-amber-50 text-amber-800'}`}>{history.data.availability.message}</div>}<Card><CardContent className="space-y-3 pt-5 text-sm"><p>{history.data.conclusion}</p><p><b>{t.history.diagnosticOnly}</b> {history.data.diagnostics.join('; ')}.</p><p>{t.history.labelsNote}</p></CardContent></Card><h2 className="text-lg font-semibold">{t.history.timeline}</h2>{history.data.phases.map(phase => <Card key={phase.source} className="border-l-4 border-l-sky-200"><CardHeader><CardTitle>{phase.title}</CardTitle></CardHeader><CardContent><ReportHighlights content={phase.content} /><details><summary className="cursor-pointer text-sm text-sky-700">{t.history.readSource}</summary><ResearchReport content={phase.content} /></details><p className="mt-3 break-all text-xs text-slate-500">{phase.source} · SHA-256 {phase.sha256}</p></CardContent></Card>)}<Card><CardHeader><CardTitle>{t.history.artifacts}</CardTitle></CardHeader><CardContent className="space-y-3">{history.data.artifacts.map(artifact => <details key={artifact.source}><summary className="cursor-pointer break-all text-sm">{artifact.source}{artifact.unavailable ? t.history.unavailableSuffix : ''}</summary><pre className="max-h-96 overflow-auto whitespace-pre-wrap p-3 text-xs">{JSON.stringify(artifact.data, null, 2)}</pre><p className="break-all text-xs text-slate-500">SHA-256 {artifact.sha256}</p></details>)}</CardContent></Card></>}</div>}
    </section>
  </main>;
}

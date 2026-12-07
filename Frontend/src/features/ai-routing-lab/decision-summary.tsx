import type { Diagnostics } from './api';
import { numberLabel } from './presentation';

export function DecisionSummary({ diagnostics: d, policyId }: { diagnostics?: Diagnostics | null; policyId: string }) {
  if (!d) return <section className="rounded border p-4"><h3 className="font-semibold">Decision Summary</h3><p className="text-sm">N/A — this historical run did not record full-trajectory diagnostics. Run a new demonstration to collect them.</p></section>;
  const fields = [
    ['Total routing decisions', 'totalDecisions'], ['Valid actions', 'validActions'], ['Invalid actions', 'invalidActions'], ['Policy decisions', 'policyDecisions'],
    ['Same-state SYSTEM comparisons', 'comparedDecisions'], ['SYSTEM-agreement count', 'agreements'], ['SYSTEM-disagreement count', 'disagreements'],
    ['Agreement percentage', 'agreementPct', '%'], ['Explicit SYSTEM retentions / fallbacks', 'explicitFallbacks'], ['Inference failures', 'inferenceFailures'], ['Missing diagnostics', 'missingDiagnostics'],
    ['Mean inference latency', 'meanInferenceMs', ' ms'], ['P95 inference latency', 'p95InferenceMs', ' ms'],
    ...(policyId === 'CANDIDATE_VALUE' ? [['Model evaluations', 'modelEvaluations'], ['Alternative proposals', 'alternativeProposals'], ['Accepted alternatives', 'acceptedAlternatives'], ['Conservative rejections', 'conservativeRejections']] : []),
    ...(policyId === 'CONDITIONAL_RR_SYSTEM' ? [['Condition evaluations', 'conditionEvaluations'], ['Round Robin branch activations', 'roundRobinBranches'], ['SYSTEM branch activations', 'systemBranches']] : []),
    ...(policyId.startsWith('LOOKAHEAD') ? [['Planning nodes expanded', 'planningNodes'], ['Planning rollouts', 'planningRollouts'], ['Maximum search depth reached', 'maxDepthReached'], ['Budget exhaustions', 'budgetExhaustions'], ['Mean planning latency', 'meanPlanningMs', ' ms'], ['P95 planning latency', 'p95PlanningMs', ' ms']] : []),
  ];
  return <section aria-label="Decision Summary" className="space-y-3 rounded border p-4"><h3 className="font-semibold">Decision Summary</h3><p className="text-xs text-slate-600">Entire completed research trajectory; excludes the independent SYSTEM baseline. Agreement compares both step and room on the research decision’s same observable state. These counters include decisions beyond the explorer’s first 100 rows.</p>
    <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{fields.map(([label, field, unit]) => <div key={field}><dt className="text-xs text-slate-600">{label}</dt><dd className="font-medium">{typeof d[field] === 'number' ? numberLabel(d[field] as number, unit ?? '', unit ? 3 : 0) : 'N/A — not recorded / not applicable'}</dd></div>)}</dl>
    {policyId === 'CANDIDATE_VALUE' && <p className="text-xs">A conservative rejection explicitly retains SYSTEM under the saved threshold; it is an intentional policy rule, not an inference failure. A singleton valid set retains SYSTEM without a model evaluation. Alternative proposals count decisions with a scored best alternative, including alternatives that were rejected.</p>}
    {policyId === 'CONDITIONAL_RR_SYSTEM' && <p className="text-xs">Existing switching rule: SEQUENTIAL workflow AND HOMOGENEOUS processing → Round Robin; otherwise SYSTEM. No numeric activation threshold.</p>}
    {policyId.startsWith('LOOKAHEAD') && <><p className="break-all text-xs">Full action sequence SHA-256 (patient, timestamp, step, room): {String(d.actionSequenceHash)}. Compare only runs with the same scenario hash. Equal aggregate metrics alone do not prove equal sequences. Depth reached is the observed maximum, not the requested depth on every decision.</p><p className="text-xs">Depth counts: {JSON.stringify(d.depthCounts)} · Maximum currently routable patients: {String(d.maxRootRoutablePatients ?? 'N/A')}. The existing planner expands currently routable observed patients; it does not advance hospital events or reveal future arrivals during search.</p></>}
    <p className="break-words text-xs">Recorded decision reasons: {JSON.stringify(d.reasons)}</p>
  </section>;
}

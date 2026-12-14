import type { Diagnostics } from './api';
import { numberLabel } from './presentation';
import { useT } from '@/i18n/provider';

export function DecisionSummary({ diagnostics: d, policyId }: { diagnostics?: Diagnostics | null; policyId: string }) {
  const t = useT().aiLab.summary;
  if (!d) return <section className="rounded border p-4"><h3 className="font-semibold">{t.title}</h3><p className="text-sm">{t.notRecorded}</p></section>;
  type Field = keyof typeof t.fields;
  const keys: Array<[Field, string?]> = [
    ['totalDecisions'], ['validActions'], ['invalidActions'], ['policyDecisions'],
    ['comparedDecisions'], ['agreements'], ['disagreements'],
    ['agreementPct', '%'], ['explicitFallbacks'], ['inferenceFailures'], ['missingDiagnostics'],
    ['meanInferenceMs', ' ms'], ['p95InferenceMs', ' ms'],
    ...(policyId === 'CANDIDATE_VALUE' ? [['modelEvaluations'], ['alternativeProposals'], ['acceptedAlternatives'], ['conservativeRejections']] as Array<[Field]> : []),
    ...(policyId === 'CONDITIONAL_RR_SYSTEM' ? [['conditionEvaluations'], ['roundRobinBranches'], ['systemBranches']] as Array<[Field]> : []),
    ...(policyId.startsWith('LOOKAHEAD') ? [['planningNodes'], ['planningRollouts'], ['maxDepthReached'], ['budgetExhaustions'], ['meanPlanningMs', ' ms'], ['p95PlanningMs', ' ms']] as Array<[Field, string?]> : []),
  ];
  const fields = keys.map(([field, unit]) => [t.fields[field], field, unit] as const);
  return <section aria-label={t.title} className="space-y-3 rounded border p-4"><h3 className="font-semibold">{t.title}</h3><p className="text-xs text-slate-600">{t.intro}</p>
    <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{fields.map(([label, field, unit]) => <div key={field}><dt className="text-xs text-slate-600">{label}</dt><dd className="font-medium">{typeof d[field] === 'number' ? numberLabel(d[field] as number, unit ?? '', unit ? 3 : 0) : t.notApplicable}</dd></div>)}</dl>
    {policyId === 'CANDIDATE_VALUE' && <p className="text-xs">{t.candidateValue}</p>}
    {policyId === 'CONDITIONAL_RR_SYSTEM' && <p className="text-xs">{t.conditional}</p>}
    {policyId.startsWith('LOOKAHEAD') && <><p className="break-all text-xs">{t.lookaheadHash(String(d.actionSequenceHash))}</p><p className="text-xs">{t.lookaheadDepth(JSON.stringify(d.depthCounts), String(d.maxRootRoutablePatients ?? 'N/A'))}</p></>}
    <p className="break-words text-xs">{t.reasons(JSON.stringify(d.reasons))}</p>
  </section>;
}

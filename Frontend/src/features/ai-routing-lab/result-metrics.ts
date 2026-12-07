import type { LabResult } from './api';
export const resultMetrics: { label: string; unit: string; lower: boolean | null; digits?: number; get: (r: LabResult) => number | null }[] = [
  { label: 'Average Wait', unit: ' s', lower: true, get: r => r.metrics.averageWaitingTimeMs / 1000 },
  { label: 'P95 Wait', unit: ' s', lower: true, get: r => r.metrics.p95WaitingTimeMs / 1000 },
  { label: 'Average LOS', unit: ' s', lower: true, get: r => r.metrics.averageLengthOfStayMs / 1000 },
  { label: 'Throughput', unit: ' patients/h', lower: false, get: r => r.metrics.throughputPerSimHour },
  { label: 'Utilization', unit: '%', lower: null, get: r => r.metrics.averageRoomUtilizationPct },
  { label: 'Completed Patients', unit: '', lower: false, digits: 0, get: r => r.metrics.completedPatientCount },
  { label: 'Completed service-wait observations', unit: '', lower: false, digits: 0, get: r => r.completedServiceWaitObservations },
  { label: 'Invalid Actions', unit: '', lower: true, digits: 0, get: r => r.invalidActions },
  { label: 'Total Runtime', unit: ' ms', lower: true, get: r => r.totalRuntimeMs },
  { label: 'AI Inference Latency (mean/decision)', unit: ' ms', lower: true, get: r => r.inferenceLatencyMs },
  { label: 'Total AI inference time', unit: ' ms', lower: true, get: r => r.totalInferenceMs ?? null },
  { label: 'AI Inference Latency (P95/decision)', unit: ' ms', lower: true, get: r => typeof r.diagnostics?.p95InferenceMs === 'number' ? r.diagnostics.p95InferenceMs : null },
  { label: 'Planning latency (mean/decision)', unit: ' ms', lower: true, get: r => r.diagnostics?.meanPlanningMs ?? null },
  { label: 'Planning latency (P95/decision)', unit: ' ms', lower: true, get: r => r.diagnostics?.p95PlanningMs ?? null },
];
export function tradeoffSummary(b: LabResult, r: LabResult) {
  if (resultMetrics.slice(0, 8).every(row => row.get(b)?.toFixed(row.digits ?? 2) === row.get(r)?.toFixed(row.digits ?? 2))) return 'No measurable difference in displayed performance metrics. Decision-level diagnostics are required to determine whether the policies selected identical actions.';
  const direction = (baseline: number, research: number) => research === baseline ? 'unchanged' : research < baseline ? 'lower' : 'higher';
  return `${direction(b.metrics.averageWaitingTimeMs, r.metrics.averageWaitingTimeMs)} mean wait, ${direction(b.metrics.p95WaitingTimeMs, r.metrics.p95WaitingTimeMs)} P95 wait relative to SYSTEM in this scenario. This describes the observed mean-versus-tail tradeoff; it does not establish a causal explanation.`;
}

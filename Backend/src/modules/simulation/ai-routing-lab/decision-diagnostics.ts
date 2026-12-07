import { createHash } from 'node:crypto';

export const actionIdentity = (a: { visitStepId: string; roomId: string }) => JSON.stringify([a.visitStepId, a.roomId]);
export const nearestRank95 = (values: number[]) => values.length ? [...values].sort((a, b) => a - b)[Math.ceil(values.length * .95) - 1] : null;

/** Full-trajectory event aggregation; independent of the bounded explorer sample. */
export class DecisionDiagnostics {
  private rows: any[] = [];
  private sequence = createHash('sha256');
  record(row: any) {
    this.rows.push(row);
    this.sequence.update(JSON.stringify([row.patientId, row.simTimeMs, row.selectedAction.visitStepId, row.selectedAction.roomId]) + '\n');
  }
  finish() {
    const rows = this.rows, count = (predicate: (r: any) => boolean) => rows.filter(predicate).length;
    const known = rows.filter(r => r.systemOnCurrentState && typeof r.agrees === 'boolean');
    const latency = rows.map(r => r.inferenceLatencyMs).filter((n): n is number => typeof n === 'number');
    const planning = rows.map(r => r.planningLatencyMs).filter((n): n is number => typeof n === 'number');
    const details = rows.map(r => r.diagnostics).filter(Boolean);
    const sum = (field: string) => details.reduce((n, d) => n + (typeof d[field] === 'number' ? d[field] : 0), 0);
    const has = (field: string) => details.some(d => d[field] !== undefined);
    const flags = (field: string) => details.length === rows.length && details.length > 0 && details.every(d => typeof d[field] === 'boolean') ? details.filter(d => d[field] === true).length : null;
    return {
      version: 'decision-events/v1', scope: 'Entire completed research trajectory', totalDecisions: rows.length,
      validActions: count(r => r.maskValid === true), invalidActions: count(r => r.maskValid === false),
      policyDecisions: rows.length, comparedDecisions: known.length,
      agreements: known.length ? known.filter(r => r.agrees).length : null,
      disagreements: known.length ? known.filter(r => !r.agrees).length : null,
      agreementPct: known.length ? known.filter(r => r.agrees).length / known.length * 100 : null,
      explicitFallbacks: flags('explicitFallback'), inferenceFailures: rows.every(r => typeof r.inferenceFailure === 'boolean') ? count(r => r.inferenceFailure === true) : null,
      missingDiagnostics: count(r => !r.diagnostics || r.diagnostics.kind === 'missing' || !r.systemOnCurrentState || typeof r.agrees !== 'boolean'),
      meanInferenceMs: latency.length ? latency.reduce((a, b) => a + b, 0) / latency.length : null,
      p95InferenceMs: nearestRank95(latency), meanPlanningMs: planning.length ? planning.reduce((a, b) => a + b, 0) / planning.length : null,
      p95PlanningMs: nearestRank95(planning), actionSequenceHash: this.sequence.digest('hex'),
      modelEvaluations: flags('modelEvaluated'), alternativeProposals: flags('alternativeProposed'), acceptedAlternatives: flags('acceptedAlternative'), conservativeRejections: flags('conservativeRejection'),
      conditionEvaluations: flags('conditionEvaluated'), roundRobinBranches: flags('roundRobinBranch'), systemBranches: flags('systemBranch'),
      planningNodes: has('nodesExpanded') ? sum('nodesExpanded') : null, planningRollouts: has('rollouts') ? sum('rollouts') : null,
      maxDepthReached: has('depthReached') ? Math.max(...details.map(d => d.depthReached ?? 0)) : null,
      maxRootRoutablePatients: has('rootRoutablePatients') ? Math.max(...details.map(d => d.rootRoutablePatients ?? 0)) : null,
      depthCounts: details.reduce<Record<string, number>>((counts, d) => { if (typeof d.depthReached === 'number') counts[d.depthReached] = (counts[d.depthReached] ?? 0) + 1; return counts; }, {}),
      budgetExhaustions: flags('budgetExhausted'),
      reasons: details.reduce<Record<string, number>>((counts, d) => { if (d.reason) counts[d.reason] = (counts[d.reason] ?? 0) + 1; return counts; }, {}),
    };
  }
}

import { actionIdentity, DecisionDiagnostics, nearestRank95 } from './decision-diagnostics';
import { decisionPage, DecisionQuerySchema } from './decision-page';

describe('recorded diagnostics integrity', () => {
  it('compares full candidate identities without delimiter collisions', () => {
    expect(actionIdentity({ visitStepId: 'a/b', roomId: 'c' })).not.toBe(actionIdentity({ visitStepId: 'a', roomId: 'b/c' }));
  });
  it('aggregates entire trajectory, preserves missing events and counts fallback explicitly', () => {
    const summary = new DecisionDiagnostics();
    for (let index = 0; index < 125; index++) summary.record({ patientId: String(index), simTimeMs: index, selectedAction: { visitStepId: 'A', roomId: 'R' }, systemOnCurrentState: { visitStepId: 'A', roomId: 'R' }, agrees: index < 120, maskValid: true, inferenceLatencyMs: index, diagnostics: { explicitFallback: index < 100, reason: 'THRESHOLD' } });
    expect(summary.finish()).toMatchObject({ totalDecisions: 125, validActions: 125, agreements: 120, disagreements: 5, explicitFallbacks: 100, modelEvaluations: null, p95InferenceMs: 118 });
    const missing = new DecisionDiagnostics(); missing.record({ selectedAction: { visitStepId: 'A', roomId: 'R' } });
    expect(missing.finish()).toMatchObject({ agreements: null, explicitFallbacks: null, missingDiagnostics: 1, inferenceFailures: null });
  });
  it('filters unknown agreement separately from disagreement, and filters before pagination', () => {
    const rows = Array.from({ length: 50 }, (_, index) => ({ index, trajectory: 'CANDIDATE_VALUE', agrees: index === 0 ? undefined : false, diagnostics: index > 10 ? { explicitFallback: true } : undefined }));
    expect(decisionPage(rows, DecisionQuerySchema.parse({ filter: 'fallback', offset: 20 })).rows[0].index).toBe(31);
    expect(decisionPage(rows, DecisionQuerySchema.parse({ filter: 'disagreement' })).total).toBe(49);
    expect(decisionPage(rows, DecisionQuerySchema.parse({ filter: 'missing' })).total).toBe(50);
  });
  it('uses nearest rank on recorded latency samples', () => {
    expect(nearestRank95([])).toBeNull(); expect(nearestRank95([8, 2, 4])).toBe(8);
  });
});

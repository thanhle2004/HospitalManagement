import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { generateBenchmarkScenario } from '../benchmark/benchmark-scenario.generator';
import { ResearchEpisodeController } from '../research-routing/research-episode.controller';
import { applyResearchScenarioVariant } from '../research-routing/research-scenario-variant';
import { ObservableHeuristicPolicy } from '../research-routing/heuristic-routing.policy';
import { HospitalLookaheadPlanner } from '../research-routing/hospital-lookahead-planner';
import { SystemCompatibilityPolicy } from '../research-routing/system-compatibility.policy';
import { encodeObservation } from '../research-routing/observation-encoder';
import { encodeCandidateObservation } from '../research-routing/candidate-observation-encoder';
import { LabConfig, MAX_LOGS } from './lab-contract';
import { isLearned } from './policy-registry';
import { actionIdentity, DecisionDiagnostics } from './decision-diagnostics';
import { InferenceWorker } from './inference-worker';

export async function runPairedLab(config: LabConfig, progress: (value: unknown) => void = () => undefined, signal?: AbortSignal) {
  const pairedStarted = performance.now();
  const scenario = applyResearchScenarioVariant(generateBenchmarkScenario(config), config.roomAllocation === 'UNEVEN' ? { id: 'UI_AI_1_UNEVEN', serviceRoomCounts: { SERVICE_A: 1, SERVICE_B: 3, SERVICE_C: 1, SERVICE_D: 2, SERVICE_E: 1 } } : undefined);
  const scenarioHash = createHash('sha256').update(JSON.stringify(scenario)).digest('hex');
  const system = new SystemCompatibilityPolicy(); const inference = new InferenceWorker();
  const learned = isLearned(config.policyId); let checkpoint: unknown = null;
  const key = actionIdentity;
  const decisions: unknown[] = [], results = [];
  try {
    if (learned) checkpoint = await inference.start(config.policyId);
    for (const trajectory of ['SYSTEM', config.policyId] as const) {
      const controller = new ResearchEpisodeController(); controller.resetScenario(structuredClone(scenario));
      const heuristic = new ObservableHeuristicPolicy(trajectory === 'RESIDUAL_WORKLOAD_ETA' || trajectory === 'PROJECTED_WORKLOAD' || trajectory === 'CONDITIONAL_RR_SYSTEM' ? trajectory : 'SYSTEM', config.workflow, config.processingProfile);
      const planner = new HospitalLookaheadPlanner({ depth: trajectory === 'LOOKAHEAD_3' ? 3 : 2, candidateLimit: 3, rollouts: 4, operationLimit: trajectory === 'LOOKAHEAD_3' ? 160 : 64, runtimeLimitMs: 100, planningSeed: 5609999, downstreamWeight: .1, terminalBacklogWeight: .05 });
      const diagnosticsSummary = new DecisionDiagnostics();
      let count = 0, inferenceMs = 0; const started = performance.now();
      try { while (!controller.isTerminated()) {
        if (signal?.aborted) throw new Error('Run cancelled');
        const observation = controller.getObservation()!, valid = controller.getValidActions(), mask = controller.getActionMask();
        const sys = system.decide(observation, valid).action;
        let action = sys, latencyMs: number | null = null, planningLatencyMs: number | null = null;
        let diagnostics: Record<string, any> = { kind: 'system', reason: 'SYSTEM_COMPATIBILITY', explicitFallback: false };
        if (trajectory !== 'SYSTEM') {
          if (learned) { const output = await inference.predict({ diagnostics: true, observation: encodeObservation(observation), candidateObservation: encodeCandidateObservation(observation, mask.catalog, mask.mask), mask: mask.mask, systemIndex: mask.catalog.findIndex(a => key(a) === key(sys)) });
            if (!Number.isInteger(output.action) || mask.mask[output.action] !== 1) throw new Error('Invalid inference action; no fallback');
            action = mask.catalog[output.action]; latencyMs = output.latencyMs; inferenceMs += output.latencyMs; diagnostics = output.diagnostics ?? { kind: 'missing' };
            if (Array.isArray(diagnostics.candidateScores)) diagnostics.candidateScores = diagnostics.candidateScores.map((score: any) => ({ ...score, action: mask.catalog[score.index] }));
          } else if (trajectory.startsWith('LOOKAHEAD')) { const planningSnapshot = controller.snapshot(); const rootRoutablePatients = planningSnapshot.patients.filter(p => !p.steps.some(s => s.state.status === 'QUEUED' || s.state.status === 'IN_SERVICE') && p.steps.some(s => s.state.status === 'READY')).length; const decision = planner.decide(planningSnapshot, observation, valid); if (decision.diagnostics.fallback) throw new Error(`Lookahead budget/validity failure: ${decision.reason}; no substituted result`); action = decision.action; planningLatencyMs = decision.diagnostics.runtimeMs; diagnostics = { ...decision.diagnostics, kind: 'lookahead', rootRoutablePatients, reason: decision.reason, explicitFallback: decision.diagnostics.fallback }; }
          else { const decision = heuristic.decide(controller.snapshot(), observation, valid); action = decision.action; diagnostics = { ...decision.diagnostics, kind: 'heuristic', reason: decision.reason, scoreMs: decision.scoreMs, explicitFallback: false };
            if (trajectory === 'CONDITIONAL_RR_SYSTEM') diagnostics = { ...diagnostics, conditionEvaluated: true, roundRobinBranch: decision.reason === 'CONDITIONAL_ROUND_ROBIN', systemBranch: decision.reason === 'SYSTEM_COMPATIBILITY', conditionRule: 'workflow === SEQUENTIAL && processingProfile === HOMOGENEOUS (categorical; no numeric threshold)' }; }
        }
        if (!valid.actions.some(a => key(a) === key(action))) throw new Error('Invalid routing action; run failed');
        // First 100 decisions from each trajectory. Distinct state provenance is explicit.
        const row = { observation, trajectory, index: count, simTimeMs: observation.decisionTimeMs, patientId: observation.patientId, readySteps: observation.steps.filter(s => s.status === 'READY').map(s => s.visitStepId), candidates: valid.actions.map(a => { const r = observation.rooms.find(r => r.roomId === a.roomId)!; const s = observation.steps.find(s => s.visitStepId === a.visitStepId)!; return { ...a, estimatedWaitSeconds: (r.waitingCount + r.inServiceCount) * s.expectedAverageProcessTimeSeconds }; }), selectedAction: action, systemOnCurrentState: sys, agrees: key(sys) === key(action), maskValid: true, inferenceLatencyMs: latencyMs, planningLatencyMs, diagnostics, inferenceFailure: false, observableStateHash: createHash('sha256').update(JSON.stringify(observation)).digest('hex') };
        if (trajectory !== 'SYSTEM') diagnosticsSummary.record(row);
        if (count < MAX_LOGS / 2) decisions.push(row);
        controller.step(action); count++;
        if (count % 10 === 0) { progress({ trajectory, decisions: count, fraction: ((trajectory === 'SYSTEM' ? 0 : 1) + count / (config.patientCount * scenario.steps.length)) / 2 }); await new Promise<void>(resolve => setImmediate(resolve)); }
      }
      const result = controller.getEpisodeMetrics();
      const serviceWaitObservations = controller.snapshot().waits.length;
      if (result.metrics.completedPatientCount !== config.patientCount) throw new Error('Incomplete patient population');
      results.push({ policyId: trajectory, scenarioHash, metrics: result.metrics, completedServiceWaitObservations: serviceWaitObservations, invalidActions: 0, totalRuntimeMs: performance.now() - started, inferenceLatencyMs: trajectory !== 'SYSTEM' && learned ? inferenceMs / count : null, totalInferenceMs: trajectory !== 'SYSTEM' && learned ? inferenceMs : null, decisions: count, simulationTimeMs: result.simulationTimeMs, diagnostics: trajectory === 'SYSTEM' ? null : diagnosticsSummary.finish(), rooms: result.rooms });
      } finally { controller.close(); }
    }
    const parameterIntegrity = learned ? await inference.verifyParameters() : null;
    if (parameterIntegrity && !parameterIntegrity.parametersUnchanged) throw new Error('Frozen model parameters changed; run failed');
    return { scenarioHash, roomConfiguration: scenario.rooms, services: scenario.steps, checkpoint, parameterIntegrity, totalPairedRuntimeMs: performance.now() - pairedStarted, results, decisions, descriptiveOnly: true, decisionSampling: 'First 100 decisions from each independent trajectory; SYSTEM on research state is counterfactual, not the SYSTEM trajectory.' };
  } finally { inference.close(); }
}

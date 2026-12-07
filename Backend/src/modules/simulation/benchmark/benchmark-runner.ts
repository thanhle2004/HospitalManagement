import { RoutingCandidate } from '../../routing/strategies/routing-strategy.interface';
import { SeededRng } from '../engine/rng';
import { ResearchEpisodeController } from '../research-routing/research-episode.controller';
import { ResearchRoutingPolicy, RoutingObservation, ValidActionSet } from '../research-routing/research-routing.types';
import { SystemCompatibilityPolicy } from '../research-routing/system-compatibility.policy';
import { BENCHMARK_ALGORITHM_LABELS, createBenchmarkStrategy } from './benchmark-strategy.factory';
import { BenchmarkAlgorithm, BenchmarkRunResult, BenchmarkScenario } from './benchmark.types';

export function runBenchmarkScenario(scenario: BenchmarkScenario, algorithm: BenchmarkAlgorithm): BenchmarkRunResult {
  const strategy = createBenchmarkStrategy(algorithm); const rng = new SeededRng(scenario.seed);
  return drive(scenario, (observation, valid) => {
    const steps = new Map(observation.steps.map((s) => [s.visitStepId, s])); const rooms = new Map(observation.rooms.map((r) => [r.roomId, r]));
    const candidates: RoutingCandidate[] = valid.actions.map((a) => { const s = steps.get(a.visitStepId)!; const r = rooms.get(a.roomId)!; return { visitStepId: s.strategyVisitStepId, visitStepDisplayOrder: s.displayOrder, room: { id: r.strategyRoomId, roomNumber: r.roomId, sortOrder: r.sortOrder }, inServiceCount: r.inServiceCount, waitingCount: r.waitingCount, effectiveAverageProcessTimeSeconds: s.expectedAverageProcessTimeSeconds, estimatedWaitingSeconds: (r.inServiceCount + r.waitingCount) * s.expectedAverageProcessTimeSeconds }; });
    const selected = strategy.select(candidates, { random: () => rng.float(`routing:${algorithm}`) });
    const index = candidates.findIndex((c) => c.visitStepId === selected.selectedVisitStepId && c.room.id === selected.selectedRoomId);
    return valid.actions[index];
  }, algorithm);
}

export function runBenchmarkScenarioWithResearchPolicy(scenario: BenchmarkScenario, policy: ResearchRoutingPolicy = new SystemCompatibilityPolicy()): BenchmarkRunResult {
  return drive(scenario, (observation, valid) => policy.decide(observation, valid).action, 'SYSTEM');
}

function drive(scenario: BenchmarkScenario, select: (observation: RoutingObservation, valid: ValidActionSet) => { visitStepId: string; roomId: string }, algorithm: BenchmarkAlgorithm): BenchmarkRunResult {
  const controller = new ResearchEpisodeController(); controller.resetScenario(scenario);
  while (!controller.isTerminated()) controller.step(select(controller.getObservation()!, controller.getValidActions()));
  const result = controller.getEpisodeMetrics();
  return { ...result, algorithm, algorithmLabel: BENCHMARK_ALGORITHM_LABELS[algorithm] };
}

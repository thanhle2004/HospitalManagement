import { createInterface } from 'node:readline';
import { ResearchEpisodeController } from './research-episode.controller';
import { encodeObservation, ENCODED_OBSERVATION_SIZE, OBSERVATION_SCHEMA_VERSION } from './observation-encoder';
import { MAX_RESEARCH_ACTIONS } from './action-mask';
import { BenchmarkConfig } from '../benchmark/benchmark.types';
import { SystemCompatibilityPolicy } from './system-compatibility.policy';
import { RandomValidPolicy } from './random-valid.policy';
import { encodeCandidateObservation } from './candidate-observation-encoder';
import { ResearchScenarioVariant } from './research-scenario-variant';
import { extractEnhancedObservableFeatures } from './enhanced-observable-features';

type ResearchConfig = Omit<BenchmarkConfig, 'seed'> & { researchVariant?: ResearchScenarioVariant };
type Request = { id: number; command: 'reset'; seed: number; config: ResearchConfig; policySeed?: number } | { id: number; command: 'step'; action: number } | { id: number; command: 'policyStep'; policy: 'SYSTEM' | 'RANDOM_VALID' } | { id: number; command: 'scoreSystem' } | { id: number; command: 'close' };
const controller = new ResearchEpisodeController();
const systemPolicy = new SystemCompatibilityPolicy();
let randomPolicy = new RandomValidPolicy(0);

function state(reward = 0) {
  const observation = controller.getObservation(); const actionMask = controller.getActionMask();
  const terminated = controller.isTerminated();
  const snapshot = observation ? controller.snapshot() : null;
  const enhancedFeatures = observation && snapshot ? actionMask.catalog.map((action) => extractEnhancedObservableFeatures(snapshot, observation, action)) : null;
  return { observation: observation ? encodeObservation(observation) : new Array(ENCODED_OBSERVATION_SIZE).fill(0), candidateObservation: observation ? encodeCandidateObservation(observation, actionMask.catalog, actionMask.mask) : null, actionMask: actionMask.mask, actionCount: actionMask.catalog.length, reward, terminated, truncated: false, info: { observationSchemaVersion: OBSERVATION_SCHEMA_VERSION, candidateObservationSchemaVersion: 2, actionCatalog: actionMask.catalog, enhancedFeatures, simTimeMs: observation?.decisionTimeMs ?? controller.getEpisodeMetrics().simulationTimeMs, ...(terminated ? { episodeResult: controller.getEpisodeMetrics() } : {}) } };
}

const lines = createInterface({ input: process.stdin, terminal: false });
lines.on('line', (line) => {
  let request: Request | undefined;
  try {
    request = JSON.parse(line) as Request;
    if (request.command === 'reset') { const { researchVariant, ...config } = request.config; controller.reset(config, request.seed, researchVariant); randomPolicy = new RandomValidPolicy(request.policySeed ?? request.seed); process.stdout.write(`${JSON.stringify({ id: request.id, ok: true, ...state() })}\n`); return; }
    if (request.command === 'step') {
      const mapping = controller.getActionMask();
      if (!Number.isInteger(request.action) || request.action < 0 || request.action >= mapping.catalog.length || mapping.mask[request.action] !== 1) throw new Error(`Invalid action index: ${request.action}`);
      const result = controller.step(mapping.catalog[request.action]); process.stdout.write(`${JSON.stringify({ id: request.id, ok: true, ...state(result.reward) })}\n`); return;
    }
    if (request.command === 'policyStep') {
      const observation = controller.getObservation(); if (!observation) throw new Error('Episode has no pending routing decision');
      const valid = controller.getValidActions(); const policy = request.policy === 'SYSTEM' ? systemPolicy : randomPolicy;
      const decision = policy.decide(observation, valid); const result = controller.step(decision.action); const next = state(result.reward); process.stdout.write(`${JSON.stringify({ id: request.id, ok: true, ...next, info: { ...next.info, selectedAction: decision.action, selectionReason: decision.reason } })}\n`); return;
    }
    if (request.command === 'scoreSystem') {
      const observation = controller.getObservation(); if (!observation) throw new Error('Episode has no pending routing decision');
      const decision = systemPolicy.decide(observation, controller.getValidActions()); process.stdout.write(`${JSON.stringify({ id: request.id, ok: true, decision })}\n`); return;
    }
    controller.close(); process.stdout.write(`${JSON.stringify({ id: request.id, ok: true })}\n`); lines.close();
  } catch (error) {
    process.stdout.write(`${JSON.stringify({ id: request?.id ?? null, ok: false, error: error instanceof Error ? error.message : String(error) })}\n`);
  }
});
process.stderr.write(`Research bridge ready; maxActions=${MAX_RESEARCH_ACTIONS}\n`);

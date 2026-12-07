import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { InferenceWorker } from './inference-worker';
import { LabPolicyId } from './lab-contract';
import { repositoryRoot } from './lab-paths';
import { ResearchEpisodeController } from '../research-routing/research-episode.controller';
import { ObservableHeuristicPolicy } from '../research-routing/heuristic-routing.policy';
import { HospitalLookaheadPlanner } from '../research-routing/hospital-lookahead-planner';
import { createHash } from 'node:crypto';

function recordedTrainingHistory(policyId: string) {
  const file = policyId === 'INITIAL_PPO' ? 'smoke-v1/sb3-log/progress.csv' : policyId === 'CANDIDATE_PPO' ? 'candidate-v2/sb3-log/progress.csv' : policyId === 'CANDIDATE_VALUE' ? 'counterfactual-learning-v1/training-curve.csv' : null;
  if (!file) return null;
  const path = resolve(repositoryRoot(), 'research_rl/artifacts', file);
  if (!existsSync(path)) return null;
  const [header, ...lines] = readFileSync(path, 'utf8').trim().split(/\r?\n/), keys = header.split(',');
  const numberAt = (parts: string[], key: string) => { const value = parts[keys.indexOf(key)]; return value === undefined || value === '' || !Number.isFinite(Number(value)) ? null : Number(value); };
  const rows = lines.map(line => { const parts = line.split(','); return { step: numberAt(parts, 'time/total_timesteps'), epoch: numberAt(parts, 'epoch'), reward: numberAt(parts, 'rollout/ep_rew_mean'), trainingLoss: numberAt(parts, 'trainHuberLoss') ?? numberAt(parts, 'trainingHuberLoss'), validationLoss: numberAt(parts, 'validationHuberLoss') }; });
  return { source: `research_rl/artifacts/${file}`, rewardMeaning: policyId === 'CANDIDATE_PPO' ? 'Recorded training reward after training-only return normalization; not comparable to raw rewards.' : 'Recorded training metric; not a routing performance claim.', rows: rows.filter((_, i) => i % Math.max(1, Math.ceil(rows.length / 100)) === 0).slice(0, 100) };
}

export const MODEL_ARTIFACTS = {
  INITIAL_PPO: 'smoke-v1/model-final.zip', CANDIDATE_PPO: 'candidate-v2/model-final.zip',
  CANDIDATE_VALUE: 'counterfactual-learning-v1/candidate-value-model.pt',
} as const;
const names = { INITIAL_PPO: 'Initial MaskablePPO', CANDIDATE_PPO: 'Candidate-Aware PPO', CANDIDATE_VALUE: 'Candidate Value Learning', RESIDUAL_WORKLOAD_ETA: 'Residual Workload ETA', PROJECTED_WORKLOAD: 'Projected Workload', CONDITIONAL_RR_SYSTEM: 'Conditional RR/SYSTEM', LOOKAHEAD_2: 'Hospital-Wide Lookahead-2', LOOKAHEAD_3: 'Hospital-Wide Lookahead-3' };
export const isLearned = (id: string): id is keyof typeof MODEL_ARTIFACTS => id in MODEL_ARTIFACTS;
export async function discoverPolicies(probeModels = true, publish?: (rows: any[]) => void, signal?: AbortSignal) {
  const policies = [];
  // Serial probes bound CPU/memory use. Runtime checks never infer readiness from file existence.
  for (const [id, displayName] of Object.entries(names)) {
    if (signal?.aborted) break;
    const policyId = id as LabPolicyId, learned = isLearned(policyId);
    let availability = 'Ready for Inference', reason: string | null = null, verified: Record<string, unknown> = {};
    const checkpoint = learned ? `research_rl/artifacts/${MODEL_ARTIFACTS[policyId]}` : null;
    if (checkpoint) {
      if (!existsSync(resolve(repositoryRoot(), checkpoint))) { availability = 'Missing Checkpoint'; reason = checkpoint; }
      else if (!probeModels) { availability = 'Checking readiness'; reason = 'Checkpoint discovered; runtime compatibility verification is in progress'; }
      else { const worker = new InferenceWorker(); const stop = () => worker.close(); signal?.addEventListener('abort', stop, { once: true }); try { verified = await worker.start(policyId); }
        catch (error) { reason = error instanceof Error ? error.message : String(error); availability = /ModuleNotFound|ENOENT|not found|cannot find/i.test(reason) ? 'Missing Runtime Dependency' : /Schema|normalization/i.test(reason) ? 'Incompatible Schema' : 'Failed Validation'; }
        finally { signal?.removeEventListener('abort', stop); worker.close(); }
      }
    }
    if (!checkpoint) {
      const controller = new ResearchEpisodeController();
      try {
        controller.reset({ patientCount: 2, workflow: 'INDEPENDENT', processingProfile: 'HETEROGENEOUS' }, 90_000_000);
        const heuristic = new ObservableHeuristicPolicy(policyId === 'RESIDUAL_WORKLOAD_ETA' || policyId === 'PROJECTED_WORKLOAD' || policyId === 'CONDITIONAL_RR_SYSTEM' ? policyId : 'SYSTEM', 'INDEPENDENT', 'HETEROGENEOUS');
        const planner = new HospitalLookaheadPlanner({ depth: policyId === 'LOOKAHEAD_3' ? 3 : 2, candidateLimit: 3, rollouts: 4, operationLimit: policyId === 'LOOKAHEAD_3' ? 160 : 64, runtimeLimitMs: 100, planningSeed: 5609999, downstreamWeight: .1, terminalBacklogWeight: .05 });
        while (!controller.isTerminated()) {
          const observation = controller.getObservation()!, valid = controller.getValidActions();
          if (policyId.startsWith('LOOKAHEAD')) { const decision = planner.decide(controller.snapshot(), observation, valid); if (decision.diagnostics.fallback) throw new Error(decision.reason); controller.step(decision.action); }
          else controller.step(heuristic.decide(controller.snapshot(), observation, valid).action);
        }
      } catch (error) { availability = 'Failed Validation'; reason = error instanceof Error ? error.message : String(error); }
      finally { controller.close(); }
    }
    const phase = policyId === 'INITIAL_PPO' ? 'AI-3B' : policyId === 'CANDIDATE_PPO' ? 'AI-3B.2 / AI-3C' : policyId === 'CANDIDATE_VALUE' ? 'AI-4C' : policyId.startsWith('LOOKAHEAD') ? 'AI-6A' : 'AI-5B';
    const summaryFile = policyId === 'INITIAL_PPO' ? 'smoke-v1/training-summary.json' : policyId === 'CANDIDATE_PPO' ? 'candidate-v2/training-summary.json' : policyId === 'CANDIDATE_VALUE' ? 'counterfactual-learning-v1/model-training-summary.json' : null;
    const summaryPath = summaryFile && resolve(repositoryRoot(), 'research_rl/artifacts', summaryFile);
    const training = summaryPath && existsSync(summaryPath) ? JSON.parse(readFileSync(summaryPath, 'utf8')) : null;
    const checkpointHash = checkpoint && existsSync(resolve(repositoryRoot(), checkpoint)) ? createHash('sha256').update(readFileSync(resolve(repositoryRoot(), checkpoint))).digest('hex') : null;
    verified = { checkpointHash, trainingHistory: recordedTrainingHistory(policyId), ...verified };
    const historicalVerdict = policyId === 'INITIAL_PPO' ? 'AI-3B: final-scale evaluation readiness FAIL; reward scaling and index bias findings.'
      : policyId === 'CANDIDATE_PPO' ? 'Original AI-3B.2 prototype was near SYSTEM; the later AI-3C training procedure failed multi-seed and OOD generalization gates.'
      : policyId === 'CANDIDATE_VALUE' ? 'AI-4C: selected no alternatives in recorded validation/holdout; matched SYSTEM exactly, with no routing improvement.'
      : 'Below the 2% practical development improvement gate';
    policies.push({
      policyId, displayName, category: learned ? 'A — Learned model' : 'B — Non-learned policy',
      description: learned ? 'Frozen trained checkpoint; deterministic inference only.' : 'Closed-loop observable research routing policy.',
      phase, trainingRequirement: learned, checkpointRequirement: learned, checkpointId: checkpoint,
      availability, unavailableReason: reason, available: reason === null, researchOnly: true, historicalVerdict,
      runtimeDependency: learned ? 'Python, NumPy, PyTorch, Gymnasium, stable-baselines3, sb3-contrib (research_rl/requirements.txt)' : 'Node.js / existing research simulator',
      supportedConfigurations: '1–200 synthetic patients; INDEPENDENT/SEQUENTIAL/PARTIAL; HOMOGENEOUS/HETEROGENEOUS; BALANCED/UNEVEN rooms; demonstration seeds 90000000–99999999',
      observationSchema: policyId === 'INITIAL_PPO' ? 'v1: 1,249 values' : learned ? 'v2: 8 global / 12 candidate features' : 'Observable simulator state',
      actionSpace: 'Canonical step/room catalog; 4,096 maximum; invalid actions masked',
      normalization: policyId === 'INITIAL_PPO' ? 'feature-aware-v1 fixed scales; preprocessing.v1.json' : learned ? 'Fixed candidate v2 scales; no learned observation statistics' : 'Observable expected durations and workloads; no neural preprocessing',
      knownLimitations: 'Single-scenario demonstrations are descriptive. Historical failure does not prevent technical inference. Lookahead budget fallback is treated as a run failure in this lab.',
      training: training ? { status: training.status, steps: training.actualTimesteps ?? null, episodes: training.episodes ?? null, epochs: training.epochs ?? null, meanReward: training.meanRawEpisodeReward ?? training.meanEpisodeReward ?? null } : null,
      ...verified,
    });
    publish?.(policies);
  }
  return policies;
}

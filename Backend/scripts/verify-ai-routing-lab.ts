/** Verification only: frozen checkpoint inference on new demonstration seeds. */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { discoverPolicies, MODEL_ARTIFACTS } from '../src/modules/simulation/ai-routing-lab/policy-registry';
import { runPairedLab } from '../src/modules/simulation/ai-routing-lab/lab-runner';
import { repositoryRoot } from '../src/modules/simulation/ai-routing-lab/lab-paths';
import { AiRoutingLabService } from '../src/modules/simulation/ai-routing-lab/lab.service';

async function main() {
  const root = repositoryRoot(), out = resolve(root, 'artifacts/ai-routing-lab-verification'); mkdirSync(out, { recursive: true });
  const hashes = () => Object.fromEntries(Object.entries(MODEL_ARTIFACTS).map(([id, path]) => { const full = resolve(root, 'research_rl/artifacts', path); return [id, existsSync(full) ? createHash('sha256').update(readFileSync(full)).digest('hex') : null]; }));
  const jobsOnly = process.argv.includes('--jobs-only');
  const before = hashes(), policies = jobsOnly ? [] : await discoverPolicies(), runs: unknown[] = [];
  for (const [index, policy] of policies.entries()) {
    if (!policy.available) continue;
    const config = { policyId: policy.policyId, baseline: 'SYSTEM' as const, patientCount: 4, seed: 90_000_021 + index, workflow: 'PARTIAL' as const, processingProfile: 'HETEROGENEOUS' as const, roomAllocation: 'BALANCED' as const };
    const first = await runPairedLab(config), second = await runPairedLab(config);
    if (JSON.stringify(first.results.map(r => r.metrics)) !== JSON.stringify(second.results.map(r => r.metrics))) throw new Error(`${policy.policyId} nondeterministic metrics`);
    const actions = (run: typeof first) => run.decisions.map((row: any) => [row.trajectory, row.simTimeMs, row.selectedAction]);
    if (JSON.stringify(actions(first)) !== JSON.stringify(actions(second))) throw new Error(`${policy.policyId} nondeterministic actions`);
    runs.push({ policyId: policy.policyId, seed: config.seed, repeatDeterministic: true, ...first });
    console.log(`${policy.policyId}: completed real paired simulation and deterministic replay`);
  }
  const lab = new AiRoutingLabService();
  const config = { policyId: 'PROJECTED_WORKLOAD', patientCount: 100, seed: 90_000_040, workflow: 'INDEPENDENT', processingProfile: 'HETEROGENEOUS', roomAllocation: 'BALANCED' };
  const job = await lab.start(config); let duplicateRejected = false;
  try { await lab.start(config); } catch { duplicateRejected = true; }
  lab.cancel(job.id);
  if (lab.get(job.id).status !== 'CANCELLED' || !duplicateRejected) throw new Error('Cancellation/concurrency contract failed');
  const completedJob = await lab.start({ ...config, patientCount: 4 });
  const deadline = Date.now() + 180_000;
  while (lab.get(completedJob.id).status === 'RUNNING' && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 100));
  const asyncRun = lab.get(completedJob.id);
  if (asyncRun.status !== 'COMPLETED') throw new Error(`Async job failed: ${asyncRun.error}`);
  let learnedAsyncJob: unknown = null;
  if (jobsOnly || policies.some(policy => policy.policyId === 'CANDIDATE_PPO' && policy.available)) {
    const readinessDeadline = Date.now() + 180_000;
    while (!(await lab.policies()).find(policy => policy.policyId === 'CANDIDATE_PPO')?.available && Date.now() < readinessDeadline) await new Promise(resolve => setTimeout(resolve, 250));
    const learned = await lab.start({ ...config, policyId: 'CANDIDATE_PPO', patientCount: 4, seed: 90_000_041 });
    const inferenceDeadline = Date.now() + 180_000;
    while (lab.get(learned.id).status === 'RUNNING' && Date.now() < inferenceDeadline) await new Promise(resolve => setTimeout(resolve, 100));
    const completed = lab.get(learned.id);
    if (completed.status !== 'COMPLETED' || completed.checkpointHash !== completed.result?.checkpoint?.checkpointHash) throw new Error(`Asynchronous learned inference failed: ${completed.error}`);
    learnedAsyncJob = { id: learned.id, status: completed.status, checkpointHash: completed.checkpointHash, results: completed.result.results };
    console.log('CANDIDATE_PPO: real asynchronous inference job completed with matching verified checkpoint hash');
  }
  lab.onModuleDestroy();
  const after = hashes(); if (JSON.stringify(before) !== JSON.stringify(after)) throw new Error('Checkpoint changed');
  const result = { verifiedAt: new Date().toISOString(), policies, runs, asyncJob: { id: completedJob.id, status: asyncRun.status }, learnedAsyncJob, cancellation: 'PASS', concurrency: 'PASS', checkpointHashesBefore: before, checkpointHashesAfter: after, noTraining: true };
  writeFileSync(resolve(out, jobsOnly ? 'async-verification.json' : 'verification.json'), JSON.stringify(result, null, 2));
  console.log(JSON.stringify({ policies: policies.map(p => ({ id: p.policyId, available: p.available, reason: p.unavailableReason })), verifiedPairedRuns: runs.length * 2, cancellation: 'PASS', concurrency: 'PASS', asyncJob: asyncRun.status, checkpointsUnchanged: true }, null, 2));
}
main().catch(error => { console.error(error); process.exitCode = 1; });

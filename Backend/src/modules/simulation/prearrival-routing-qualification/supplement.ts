import { strict as assert } from 'node:assert';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { makeArrivalInput } from '../prearrival-research/arrival-input';
import { Input } from '../prearrival-research/simulator';
import { ALGORITHMS, Arm } from './policies';
import { simulate, Result } from './simulator';
import { replay } from './replay';
import { OUTPUT, save } from './prepare';

assert(!existsSync(resolve(OUTPUT, 'supplement-validation.json')), 'Refuse supplemental rerun');
const startCpu = process.cpuUsage(), started = Date.now();
const progress = JSON.parse(readFileSync(resolve(OUTPUT, 'execution-progress.json'), 'utf8'));
const registry = JSON.parse(readFileSync(resolve(OUTPUT, 'seed-registry.json'), 'utf8'));
const checks: string[] = [];
const run = (i: Input, a: typeof ALGORITHMS[number], arm: Arm) => {
  assert(++progress.smallInvocations <= 100); save('execution-progress.json', progress);
  const r = simulate(i, a, arm); replay(i, r); return r;
};
for (const a of ALGORITHMS) {
  const i = makeArrivalInput({ patientCount: 4, workflow: 'PARTIAL', processingProfile: 'HETEROGENEOUS', seed: registry.roles.fixtures[3], arrivalIntervalSeconds: 10 }, 'S1');
  const j = structuredClone(i);
  // Preserve decision-time observations, change all hidden durations/delays and unarrived arrivals.
  for (let p = 0; p < j.scenario.patients.length; p++) {
    const patient = j.scenario.patients[p]; if (p) patient.arrivalTimeMs += 5000;
    for (const s of j.scenario.steps) { patient.serviceDurationsMs[s.id] *= 3; j.delaysMs[`${patient.id}/${s.id}`] *= 2; }
  }
  assert.deepEqual(run(i, a, 'B_PREARRIVAL').decisions[0], run(j, a, 'B_PREARRIVAL').decisions[0]);
  checks.push(`${a}: fixed-observation hidden-future mutation invariance`);
}
const i: Input = { delay: 'S1', fingerprint: 'simultaneous', delaysMs: { 'P0/A': 0, 'P1/A': 10000, 'P2/A': 0 }, scenario: {
  schemaVersion: 1, scenarioId: 'simultaneous', seed: registry.roles.fixtures[4], workflow: 'SEQUENTIAL', processingProfile: 'HOMOGENEOUS',
  steps: [{ id: 'A', dependencies: [], expectedAverageProcessTimeSeconds: 10, rooms: ['R'] }],
  rooms: [{ id: 'R', serviceId: 'A', sortOrder: 1, expectedAverageProcessTimeSeconds: 10 }],
  patients: [0, 1, 2].map(n => ({ id: `P${n}`, arrivalTimeMs: n === 2 ? 10000 : 0, serviceDurationsMs: { A: 10000 } })) } };
let reference: Result | undefined;
for (const arm of ['B_PREARRIVAL', 'C_NO_COMMITMENTS', 'A_FIFO'] as const) {
  const r = run(i, 'SYSTEM', arm);
  if (arm !== 'A_FIFO') {
    assert.deepEqual(r.events.filter(e => e.t === 10000 && ['COMPLETE', 'CHECKED_IN', 'ARRIVAL'].includes(e.type)).slice(0, 3).map(e => e.type), ['COMPLETE', 'CHECKED_IN', 'ARRIVAL']);
    assert.deepEqual(r.events.filter(e => e.type === 'START').map(e => e.p), [0, 1, 2]);
  }
  reference = r; checks.push(`${arm}: simultaneous-event fixture independently replayed`);
}
const j = structuredClone(i);
j.scenario.patients = j.scenario.patients.slice(0, 2); j.delaysMs['P1/A'] = 0;
j.scenario.rooms.push({ ...j.scenario.rooms[0], id: 'R2', sortOrder: 2 }); j.scenario.steps[0].rooms.push('R2');
const tied = run(j, 'ROUND_ROBIN', 'B_PREARRIVAL');
assert.deepEqual(tied.events.filter(e => e.type === 'COMPLETE').map(e => [e.t, e.r]), [[10000, 0], [10000, 1]]);
checks.push('Equal-time completions retain deterministic room/insertion order');
for (const mutate of [
  (r: Result) => { const n = r.events.findIndex(e => e.type === 'ASSIGNED'); r.events.splice(n + 1, 0, { ...r.events[n] }); },
  (r: Result) => { r.events.splice(r.events.findIndex(e => e.type === 'QUEUE_ENTER'), 1); },
  (r: Result) => { const e = r.events.find(e => e.type === 'START')!; e.p = 1; },
  (r: Result) => { r.events.find(e => e.type === 'COMPLETE')!.t--; },
]) { const bad = structuredClone(reference!); mutate(bad); assert.throws(() => replay(i, bad)); }
checks.push('Replay rejects duplicated active assignment, missing enqueue, wrong FIFO patient and invalid completion time');
const cpu = process.cpuUsage(startCpu);
save('supplement-validation.json', { passed: true, checks, additionalSmallInvocations: 14, cumulativeSmallInvocations: progress.smallInvocations, pilotRunsUnchanged: progress.pilotInvocations,
  cpuSeconds: (cpu.user + cpu.system) / 1e6, wallSeconds: (Date.now() - started) / 1000, peakRssBytes: process.resourceUsage().maxRSS * 1024 });
console.log(JSON.stringify({ passed: true, cumulativeSmallInvocations: progress.smallInvocations, pilotRuns: progress.pilotInvocations }));

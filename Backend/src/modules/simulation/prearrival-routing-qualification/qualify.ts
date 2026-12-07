import { strict as assert } from 'node:assert';
import { existsSync, readFileSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { performance } from 'node:perf_hooks';
import { BenchmarkAlgorithm, BenchmarkConfig } from '../benchmark/benchmark.types';
import { runBenchmarkScenario } from '../benchmark/benchmark-runner';
import { makeArrivalInput } from '../prearrival-research/arrival-input';
import { Delay, Input, simulate as paSimulate } from '../prearrival-research/simulator';
import { SeededRng } from '../engine/rng';
import { ALGORITHMS, Arm, PolicyAdapter, ObservedRoom } from './policies';
import { consumeQR, deterministic, hash, Result, simulate } from './simulator';
import { replay } from './replay';
import { OUTPUT, ROOT, save, sha, verifyProtected } from './prepare';

const config = JSON.parse(readFileSync(resolve(OUTPUT, 'qualification-config.json'), 'utf8'));
const registry = JSON.parse(readFileSync(resolve(OUTPUT, 'seed-registry.json'), 'utf8'));
const startWall = performance.now(), startCpu = process.cpuUsage();
const progressPath = resolve(OUTPUT, 'execution-progress.json');
const progress = existsSync(progressPath) ? JSON.parse(readFileSync(progressPath, 'utf8')) : { smallInvocations: 0, pilotInvocations: 0, checks: [] };
let smallInvocations: number = progress.smallInvocations, pilotInvocations: number = progress.pilotInvocations;
const checks: Array<{ name: string; passed: boolean }> = progress.checks;
const checkpoint = () => save('execution-progress.json', { smallInvocations, pilotInvocations, checks });
const bytesIn = (dir: string): number => readdirSync(dir).reduce((n, f) => { const p = resolve(dir, f); return n + (statSync(p).isDirectory() ? bytesIn(p) : statSync(p).size); }, 0);
const cpuSeconds = () => { const x = process.cpuUsage(startCpu); return (x.user + x.system) / 1e6; };
const guard = () => {
  assert(cpuSeconds() <= config.cpuSecondsCap, 'Qualification CPU cap');
  assert(process.resourceUsage().maxRSS * 1024 <= config.maxRssBytesCap, 'Qualification RSS cap');
  assert(bytesIn(OUTPUT) <= config.artifactBytesCap, 'Qualification artifact cap');
};
const fixture = (name: string, fn: () => void) => { if (checks.some(c => c.name === name)) return; fn(); checks.push({ name, passed: true }); checkpoint(); guard(); };
const input = (workflow: BenchmarkConfig['workflow'] = 'PARTIAL', profile: BenchmarkConfig['processingProfile'] = 'HETEROGENEOUS', delay: Delay = 'S3', n = 6, seed = registry.roles.fixtures[0]) =>
  makeArrivalInput({ patientCount: n, workflow, processingProfile: profile, seed, arrivalIntervalSeconds: 10 }, delay);
const small = (i: Input, a: BenchmarkAlgorithm, arm: Arm) => { assert(i.scenario.patients.length <= 6); assert(++smallInvocations <= config.fixtureInvocationCap); checkpoint(); const r = simulate(i, a, arm); replay(i, r); return r; };
const externalSmall = <T>(fn: () => T) => { assert(++smallInvocations <= config.fixtureInvocationCap); checkpoint(); return fn(); };
const normalized = (r: Result) => ({ ...deterministic(r), arm: 'NORMALIZED', events: r.events.filter(e => e.type !== 'QR_ISSUED' && e.type !== 'QR_CONSUMED'), rooms: r.rooms.map(x => ({ ...x, maxPre: 0 })) });

function fixtures() {
  const rooms: ObservedRoom[] = [0, 1].map(index => ({ index, serviceIndex: 0, sortOrder: index + 1, expectedSeconds: 100, pre: 0, queue: 0, active: 0 }));
  const steps = [{ index: 0, displayOrder: 1 }];
  fixture('RR persists across patients; candidate-set changes have independent rotation; fresh run resets', () => {
    const rr = new PolicyAdapter('ROUND_ROBIN', 'B_PREARRIVAL', 1);
    assert.deepEqual([rr.select(steps, rooms).room, rr.select(steps, rooms).room], [0, 1]);
    assert.equal(rr.select(steps, [rooms[1]]).room, 1);
    assert.equal(rr.select(steps, rooms).room, 0);
    assert.equal(new PolicyAdapter('ROUND_ROBIN', 'B_PREARRIVAL', 1).select(steps, rooms).room, 0);
    const s2 = [...steps, { index: 1, displayOrder: 2 }], r2 = [...rooms, { ...rooms[0], index: 2, serviceIndex: 1, sortOrder: 3 }];
    assert.equal(rr.select(s2, r2).room, 0); assert.equal(rr.select(s2, r2).room, 1);
  });
  fixture('Least Utilised persists observation history and resets per run', () => {
    const lu = new PolicyAdapter('LEAST_UTILISED', 'B_PREARRIVAL', 1);
    const busy = [{ ...rooms[0], active: 1 }, rooms[1]];
    assert.equal(lu.select(steps, busy).room, 1);
    assert.equal(lu.select(steps, rooms).room, 1);
    assert.equal(new PolicyAdapter('LEAST_UTILISED', 'B_PREARRIVAL', 1).select(steps, rooms).room, 0);
  });
  fixture('SYSTEM counts P+Q+I; C and SQ count Q+I; active counted once', () => {
    const observed = [{ ...rooms[0], pre: 3 }, { ...rooms[1], queue: 1, active: 1 }];
    assert.equal(new PolicyAdapter('SYSTEM', 'B_PREARRIVAL', 1).select(steps, observed).room, 1);
    for (const [a, arm] of [['SYSTEM', 'C_NO_COMMITMENTS'], ['SHORTEST_QUEUE', 'B_PREARRIVAL']] as const) assert.equal(new PolicyAdapter(a, arm, 1).select(steps, observed).room, 0);
    assert.equal(new PolicyAdapter('SYSTEM', 'B_PREARRIVAL', 1).candidates(steps, observed)[1].estimatedWaitingSeconds, 200);
  });
  fixture('SYSTEM numeric room ties and display order', () => {
    assert.equal(new PolicyAdapter('SYSTEM', 'B_PREARRIVAL', 1).select(steps, [{ ...rooms[1], sortOrder: 1 }, rooms[0]]).room, 0);
    const s = [{ index: 1, displayOrder: 2 }, ...steps];
    assert.equal(new PolicyAdapter('SYSTEM', 'B_PREARRIVAL', 1).select(s, [...rooms, { ...rooms[0], index: 2, serviceIndex: 1 }]).step, 0);
  });
  fixture('Independent routing/duration/delay streams and valid-only RANDOM', () => {
    const x = new SeededRng(42), y = new SeededRng(42);
    const expected = y.float('duration'); for (let n = 0; n < 100; n++) x.float('routing:RANDOM'); assert.equal(x.float('duration'), expected);
    const random = new PolicyAdapter('RANDOM', 'B_PREARRIVAL', 42);
    for (let n = 0; n < 30; n++) assert.equal(random.select(steps, [rooms[1]]).room, 1);
    const a = input(), b = input(); assert.deepEqual(a, b);
    new PolicyAdapter('RANDOM', 'B_PREARRIVAL', a.scenario.seed).select(steps, rooms); assert.deepEqual(a, input());
  });
  fixture('QR rejects absent, wrong-room, wrong-patient, wrong-state and reused tokens', () => {
    const token = { p: 0, s: 0, r: 0, used: false };
    assert.throws(() => consumeQR(undefined, 0, 0, 0, 'WAITING'));
    assert.throws(() => consumeQR({ ...token }, 0, 0, 1, 'WAITING'));
    assert.throws(() => consumeQR({ ...token }, 1, 0, 0, 'WAITING'));
    assert.throws(() => consumeQR({ ...token }, 0, 0, 0, 'READY'));
    consumeQR(token, 0, 0, 0, 'WAITING'); assert.throws(() => consumeQR(token, 0, 0, 0, 'WAITING'));
  });
  for (const workflow of ['INDEPENDENT', 'SEQUENTIAL', 'PARTIAL'] as const) for (const a of ALGORITHMS) fixture(`${a}/${workflow}: deterministic positive-delay QR/DAG/FIFO/replay/input invariance`, () => {
    const i = input(workflow), before = hash(i), r = small(i, a, 'B_PREARRIVAL'), repeat = small(i, a, 'B_PREARRIVAL');
    assert.deepEqual(deterministic(r), deterministic(repeat)); assert.equal(hash(i), before);
    assert(r.rooms.some(x => x.preAreaMs > 0));
    const bad = structuredClone(r); bad.events.splice(bad.events.findIndex(e => e.type === 'QR_CONSUMED'), 1); assert.throws(() => replay(i, bad));
  });
  for (const a of ALGORITHMS) fixture(`${a}: A-FIFO/B zero-delay exact normalized parity`, () => {
    const i = input('PARTIAL', 'HETEROGENEOUS', 'S0');
    assert.deepEqual(normalized(small(i, a, 'A_FIFO')), normalized(small(i, a, 'B_PREARRIVAL')));
  });
  for (const a of ALGORITHMS) fixture(`${a}: immediate READY arm matches current historical controller metrics`, () => {
    const i = input('INDEPENDENT', 'HETEROGENEOUS', 'S0');
    const old = externalSmall(() => runBenchmarkScenario(i.scenario, a)), r = small(i, a, 'A_READY');
    assert(Math.abs(r.metrics.meanPhysicalWaitSeconds * 1000 - old.metrics.averageWaitingTimeMs) < 1e-7);
    assert.equal(r.metrics.p95PhysicalWaitSeconds * 1000, old.metrics.p95WaitingTimeMs);
    assert(Math.abs(r.metrics.meanLosSeconds * 1000 - old.metrics.averageLengthOfStayMs) < 1e-7);
    assert.equal(r.windowMs, old.simulationTimeMs);
  });
  for (const workflow of ['INDEPENDENT', 'SEQUENTIAL', 'PARTIAL'] as const) fixture(`${workflow}: B/C match unchanged PA reference metrics and samples`, () => {
    const i = input(workflow);
    for (const [arm, policy] of [['B_PREARRIVAL', 'SYSTEM_WITH_PREARRIVAL'], ['C_NO_COMMITMENTS', 'SYSTEM_WITHOUT_PREARRIVAL']] as const) {
      const r = small(i, 'SYSTEM', arm), old = externalSmall(() => paSimulate(i, policy));
      assert(Math.abs(r.metrics.meanPhysicalWaitSeconds - old.metrics.physicalWaitSeconds) < 1e-9);
      assert(Math.abs(r.metrics.meanLosSeconds - old.metrics.losSeconds) < 1e-9);
      assert.equal(r.metrics.p95PhysicalWaitSeconds, old.metrics.p95PhysicalWaitSeconds);
    }
  });
  fixture('B/C coincide at zero delay', () => {
    const i = input('SEQUENTIAL', 'HOMOGENEOUS', 'S0');
    assert.deepEqual(normalized(small(i, 'SYSTEM', 'B_PREARRIVAL')), normalized(small(i, 'SYSTEM', 'C_NO_COMMITMENTS')));
  });
  fixture('Hand-calculated wait/LOS/READY/P95/throughput/utilization and reversed check-in FIFO', () => {
    const i: Input = { delay: 'S1', fingerprint: 'fixture', delaysMs: { 'P1/A': 20000, 'P2/A': 10000 }, scenario: {
      schemaVersion: 1, scenarioId: 'hand', seed: registry.roles.fixtures[1], workflow: 'SEQUENTIAL', processingProfile: 'HOMOGENEOUS',
      steps: [{ id: 'A', dependencies: [], expectedAverageProcessTimeSeconds: 100, rooms: ['R'] }],
      rooms: [{ id: 'R', serviceId: 'A', sortOrder: 1, expectedAverageProcessTimeSeconds: 100 }],
      patients: ['P1', 'P2'].map(id => ({ id, arrivalTimeMs: 0, serviceDurationsMs: { A: 100000 } })) } };
    const r = small(i, 'SYSTEM', 'B_PREARRIVAL');
    assert.deepEqual(r.events.filter(e => e.type === 'START').map(e => e.p), [1, 0]);
    assert.equal(r.metrics.meanPhysicalWaitSeconds, 45); assert.equal(r.metrics.p95PhysicalWaitSeconds, 90);
    assert.equal(r.metrics.meanLosSeconds, 160); assert.equal(r.metrics.p95LosSeconds, 210); assert.equal(r.metrics.meanReadyToServiceSeconds, 60);
    assert.equal(r.metrics.throughputPerHour, 2 * 3600 / 210); assert.equal(r.metrics.utilizationPct, 200 / 210 * 100);
    const bad = structuredClone(r); bad.metrics.p95LosSeconds++; assert.throws(() => replay(i, bad));
  });
  fixture('READY-priority and FIFO arms differ on a constructed queue-order witness', () => {
    const i: Input = { delay: 'S0', fingerprint: 'order-witness', delaysMs: {}, scenario: {
      schemaVersion: 1, scenarioId: 'order-witness', seed: registry.roles.fixtures[2], workflow: 'INDEPENDENT', processingProfile: 'HETEROGENEOUS',
      steps: ['A', 'B'].map(id => ({ id, dependencies: [], expectedAverageProcessTimeSeconds: id === 'A' ? 300 : 100, rooms: [`R${id}`] })),
      rooms: ['A', 'B'].map((id, n) => ({ id: `R${id}`, serviceId: id, sortOrder: n + 1, expectedAverageProcessTimeSeconds: id === 'A' ? 300 : 100 })),
      patients: [0, 1, 2].map(n => ({ id: `P${n}`, arrivalTimeMs: n * 10000, serviceDurationsMs: { A: 200000, B: 300000 } })) } };
    for (const p of i.scenario.patients) for (const s of i.scenario.steps) i.delaysMs[`${p.id}/${s.id}`] = 0;
    const a = small(i, 'SYSTEM', 'A_READY'), f = small(i, 'SYSTEM', 'A_FIFO');
    assert.notDeepEqual(a.events.filter(e => e.type === 'START'), f.events.filter(e => e.type === 'START'));
  });
  fixture('Malformed DAG/duration/delay and missing rooms fail closed', () => {
    for (const mutate of [(i: Input) => { i.scenario.steps[0].dependencies = ['MISSING']; },
      (i: Input) => { i.scenario.patients[0].serviceDurationsMs.SERVICE_A = 0; },
      (i: Input) => { i.delaysMs['P001/SERVICE_A'] = -1; },
      (i: Input) => { i.scenario.rooms = []; }]) {
      const i = input(); mutate(i); assert.throws(() => small(i, 'SYSTEM', 'B_PREARRIVAL'));
    }
  });
  fixture('Hidden-future mutation cannot affect first routing decision', () => {
    const i = input(), j = structuredClone(i);
    for (const p of j.scenario.patients) for (const s of j.scenario.steps) { p.serviceDurationsMs[s.id] *= 2; j.delaysMs[`${p.id}/${s.id}`] *= 3; }
    assert.deepEqual(small(i, 'SYSTEM', 'B_PREARRIVAL').decisions[0], small(j, 'SYSTEM', 'B_PREARRIVAL').decisions[0]);
  });
  save('fixture-results.json', { checks, smallSimulationInvocations: smallInvocations, smallInvocationCap: 100, patientCountMax: 6, pilotInvocations: 0 });
}

function pilot() {
  assert.equal(pilotInvocations, 0, 'Partial pilot must not be rerun automatically; remaining budget requires reviewed missing-only resume');
  const timings: object[] = [], evidence: object[] = [];
  const traceDir = resolve(OUTPUT, 'pilot-traces'); mkdirSync(traceDir, { recursive: true });
  for (const pair of config.pilot) {
    const seed = registry.roles.pilot[pair.pair];
    const i = makeArrivalInput({ patientCount: 100, workflow: pair.workflow, processingProfile: pair.profile, seed, arrivalIntervalSeconds: pair.interval }, pair.delay);
    const results: Result[] = [];
    for (const [side, arm] of [['left', pair.left], ['right', pair.right]] as const) {
      assert(++pilotInvocations <= 24); checkpoint(); guard();
      const start = performance.now(), cpu = process.cpuUsage();
      const r = simulate(i, pair.algorithm, arm); const simCpu = process.cpuUsage(cpu), simWallMs = performance.now() - start;
      const replayStart = performance.now(), replayCpuStart = process.cpuUsage(); const verified = replay(i, r);
      const replayCpu = process.cpuUsage(replayCpuStart), replayWallMs = performance.now() - replayStart;
      const compressStart = process.cpuUsage();
      const buffer = gzipSync(JSON.stringify({ input: i, result: r }));
      writeFileSync(resolve(traceDir, `${pair.pair}-${side}.json.gz`), buffer);
      const compressionCpu = process.cpuUsage(compressStart);
      timings.push({ pair: pair.pair, side, algorithm: pair.algorithm, arm, seed, interval: pair.interval, workflow: pair.workflow, profile: pair.profile,
        simulationCpuMs: (simCpu.user + simCpu.system) / 1000, simWallMs,
        replayCpuMs: (replayCpu.user + replayCpu.system) / 1000, replayWallMs,
        serializationCompressionCpuMs: (compressionCpu.user + compressionCpu.system) / 1000, compressedBytes: buffer.length,
        maxRssBytes: process.resourceUsage().maxRSS * 1024, selectionTiming: r.selectionTiming });
      evidence.push({ pair: pair.pair, side, arm, algorithm: pair.algorithm, seed, inputHash: hash(i), ...verified, traceSha256: sha(buffer) });
      results.push(r);
    }
    if (pair.left === pair.right) assert.deepEqual(deterministic(results[0]), deterministic(results[1]));
    else assert.deepEqual(normalized(results[0]), normalized(results[1]));
    console.log(`Qualified pilot pair ${pair.pair + 1}/12`);
  }
  save('pilot-timing.json', timings); save('pilot-validation.json', { runs: pilotInvocations, pairedChecksPassed: 12, evidence, efficacyAnalysisPerformed: false });
}

function main() {
  assert(!existsSync(resolve(OUTPUT, 'qualification-results.json')), 'Refusing overwrite');
  const preparation = JSON.parse(readFileSync(resolve(OUTPUT, 'preparation.json'), 'utf8'));
  assert.equal(sha(readFileSync(resolve(OUTPUT, 'seed-registry.json'))), preparation.registrySha256);
  assert.equal(sha(readFileSync(resolve(OUTPUT, 'qualification-config.json'))), preparation.configSha256);
  assert.equal(config.efficacyExecutionAllowed, false);
  save(`attempt-start-${smallInvocations}-${pilotInvocations}.json`, { cumulativeSmallInvocations: smallInvocations, cumulativePilotInvocations: pilotInvocations,
    sources: readdirSync(__dirname).filter(x => /\.(ts|json)$/.test(x)).map(name => ({ name, sha256: sha(readFileSync(resolve(__dirname, name))) })),
    resumedPassedFixtures: checks.map(c => c.name), sourceAmendment: 'Only floating-point tolerance in historical millisecond comparison changed after initial assertion failure; simulator unchanged.' });
  const before = verifyProtected();
  fixtures(); pilot(); guard();
  const after = verifyProtected();
  const sources = readdirSync(__dirname).filter(x => /\.(ts|json)$/.test(x)).map(name => ({ path: resolve(__dirname, name).substring(ROOT.length + 1), sha256: sha(readFileSync(resolve(__dirname, name))) }));
  save('qualification-results.json', { status: 'PASS', checks: checks.length, smallSimulationInvocations: smallInvocations, pilotRuns: pilotInvocations,
    cpuSeconds: cpuSeconds(), wallSeconds: (performance.now() - startWall) / 1000, peakRssBytes: process.resourceUsage().maxRSS * 1024,
    artifactBytesAtCompletion: bytesIn(OUTPUT), resourcesInclude: 'fixtures, 24 simulations, replay, serialization/compression and two full protected hash checks; excludes preparation and process startup',
    before, after, sourceManifest: sources, node: process.version, platform: process.platform, developmentRuns: 0, holdoutInputs: 0, holdoutRuns: 0 });
  console.log(JSON.stringify({ status: 'PASS', fixtures: smallInvocations, pilot: pilotInvocations, cpuSeconds: cpuSeconds() }));
}
try { main(); } catch (e) {
  save(`qualification-failure-${smallInvocations}-${pilotInvocations}.json`, { error: String(e), checks, smallSimulationInvocations: smallInvocations, pilotRuns: pilotInvocations, cpuSeconds: cpuSeconds(), wallSeconds: (performance.now() - startWall) / 1000, peakRssBytes: process.resourceUsage().maxRSS * 1024 });
  console.error(e); process.exitCode = 1;
}

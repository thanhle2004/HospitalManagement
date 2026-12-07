import { strict as assert } from 'node:assert';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { performance } from 'node:perf_hooks';
import { makeArrivalInput } from '../prearrival-research/arrival-input';
import { simulate, deterministic, hash, Result } from '../prearrival-routing-qualification/simulator';
import { replay } from '../prearrival-routing-qualification/replay';
import { diagnostics } from '../prearrival-routing-qualification/diagnostics';
import { CONFIG, OUTPUT, QUALIFICATION } from './protocol';
import { filesUnder, read, save, sha, verifyLock, verifyProtected } from './integrity';

const start = performance.now();
let runs = 0, current = '', newBytes = 0, costSum = 0, costMaximum = 0;
const processCpu = () => { const c = process.cpuUsage(); return (c.user + c.system) / 1e6; };
const priorArtifacts = filesUnder(QUALIFICATION).reduce((n, p) => n + statSync(p).size, 0);
const ledger = resolve(OUTPUT, 'run-ledger.jsonl'), index = resolve(OUTPUT, 'run-index.jsonl');
const norm = (r: Result) => ({ ...deterministic(r), arm: 'NORMALIZED', events: r.events.filter(e => !['QR_ISSUED', 'QR_CONSUMED'].includes(e.type)), rooms: r.rooms.map(x => ({ ...x, maxPre: 0 })) });
function resourceGuard(lockCpu: number) {
  const cumulative = CONFIG.priorMeasuredCpuSeconds + CONFIG.unmeteredPriorCpuReserveSeconds + lockCpu + processCpu();
  assert(cumulative < CONFIG.cpuSecondsCap, 'STOP: cumulative CPU cap');
  assert(process.resourceUsage().maxRSS * 1024 <= CONFIG.rssBytesCap, 'STOP: RSS cap');
  assert(priorArtifacts + newBytes + 64 * 1024 ** 2 <= CONFIG.artifactBytesCap, 'STOP: artifact cap (64MiB reporting reserve)');
  const perRun = runs ? Math.max(costSum / runs * 2, costMaximum) : .47;
  const remaining = CONFIG.expectedRuns - runs;
  assert(cumulative + remaining * perRun + CONFIG.reportingCpuReserveSeconds < CONFIG.cpuSecondsCap, 'STOP: projected CPU overrun');
  const projectedBytes = runs ? newBytes / runs * CONFIG.expectedRuns * 1.5 : 6720 * 46909 * 1.5;
  assert(priorArtifacts + projectedBytes + 64 * 1024 ** 2 <= CONFIG.artifactBytesCap, 'STOP: projected storage overrun');
  return { cumulativeCpuSecondsWithReserve: cumulative, peakRssBytes: process.resourceUsage().maxRSS * 1024,
    projectedDevelopmentCpuSeconds: remaining * perRun + processCpu(), projectedBytesWithReserve: priorArtifacts + projectedBytes + 64 * 1024 ** 2 };
}
function patientHarm(base: Result, alt: Result) {
  const baseSteps = new Map(base.records.map(r => [`${r.p}/${r.s}`, r]));
  const waits = alt.records.map(r => (r.start - r.checked - (baseSteps.get(`${r.p}/${r.s}`)!.start - baseSteps.get(`${r.p}/${r.s}`)!.checked)) / 1000);
  const los = Array.from({ length: 100 }, (_, p) => (Math.max(...alt.records.filter(r => r.p === p).map(r => r.end)) - Math.max(...base.records.filter(r => r.p === p).map(r => r.end))) / 1000);
  return { stepWaitHarmedFraction: waits.filter(v => v > 1e-9).length / 500, maxStepWaitIncreaseSeconds: Math.max(...waits),
    patientLosHarmedFraction: los.filter(v => v > 1e-9).length / 100, maxPatientLosIncreaseSeconds: Math.max(...los) };
}
function main() {
  const lock = verifyLock(); assert(!CONFIG.holdoutAllowed && CONFIG.expectedRuns === 6720);
  assert(!existsSync(ledger) && !existsSync(index), 'STOP: existing execution ledger; no automatic resimulation');
  const before = verifyProtected();
  mkdirSync(resolve(OUTPUT, 'traces'), { recursive: true });
  const inputManifest: object[] = [], controls: object[] = [], rowCounts: Record<string, number> = {};
  for (const profile of CONFIG.profiles) for (const workflow of CONFIG.workflows) for (const interval of CONFIG.intervals) for (const seed of CONFIG.seeds) {
    assert(seed >= 1832000001 && seed <= 1832000010, 'STOP: seed outside development');
    const inputs = CONFIG.delays.map(delay => makeArrivalInput({ patientCount: 100, workflow, processingProfile: profile, seed, arrivalIntervalSeconds: interval }, delay));
    const group: Record<string, Result> = {};
    for (const input of inputs) inputManifest.push({ profile, workflow, interval, seed, delay: input.delay, inputHash: hash(input), scenarioId: input.scenario.scenarioId,
      durationHash: hash(input.scenario.patients.map(p => p.serviceDurationsMs)), delayHash: hash(input.delaysMs) });
    const schedule = [
      ...CONFIG.immediateArms.flatMap(arm => CONFIG.algorithms.map(algorithm => ({ arm, algorithm, input: inputs[0] }))),
      ...inputs.flatMap(input => [
        ...CONFIG.algorithms.map(algorithm => ({ arm: 'B_PREARRIVAL' as const, algorithm, input })),
        { arm: 'C_NO_COMMITMENTS' as const, algorithm: 'SYSTEM' as const, input },
      ]),
    ];
    for (const task of schedule) {
      resourceGuard(lock.lockPreparationCpuSeconds); assert(runs < 6720, 'STOP: run-count ceiling');
      if (runs % 168 === 0) verifyLock();
      current = [profile, workflow, interval, seed, task.input.delay, task.arm, task.algorithm].join('-');
      appendFileSync(ledger, JSON.stringify({ status: 'STARTED', id: current, ordinal: runs + 1 }) + '\n');
      const beginCpu = processCpu(), beginWall = performance.now();
      const result = simulate(task.input, task.algorithm, task.arm);
      const verification = replay(task.input, result);
      assert.equal(verification.completeVisits, 100); assert.equal(verification.serviceRecords, 500); assert.equal(result.violations, 0);
      assert.equal(result.inputHash, hash(task.input));
      assert(result.selectionTiming.p95Ms <= 50 && result.selectionTiming.maxMs <= 100, 'STOP: preregistered selection timing screen');
      const diag = diagnostics(task.input, result);
      const key = `${task.arm}/${task.input.delay}/${task.algorithm}`;
      if (task.arm === 'B_PREARRIVAL' && task.input.delay === 'S0') {
        assert.deepEqual(norm(result), norm(group[`A_FIFO/S0/${task.algorithm}`]), 'STOP: A_FIFO/B S0 control');
        controls.push({ id: current, control: 'A_FIFO equals B_S0', passed: true });
      }
      if (task.arm === 'C_NO_COMMITMENTS' && task.input.delay === 'S0') {
        assert.deepEqual(norm(result), norm(group['B_PREARRIVAL/S0/SYSTEM']), 'STOP: B/C S0 control');
        controls.push({ id: current, control: 'B equals C S0', passed: true });
      }
      const baseKey = task.arm === 'C_NO_COMMITMENTS' ? `B_PREARRIVAL/${task.input.delay}/SYSTEM` : `${task.arm}/${task.input.delay}/SYSTEM`;
      const base = group[baseKey];
      if (base) {
        assert.equal(result.inputHash, base.inputHash);
        const residual = result.metrics.meanLosSeconds - base.metrics.meanLosSeconds - 5 * (result.metrics.meanPhysicalWaitSeconds - base.metrics.meanPhysicalWaitSeconds);
        assert(Math.abs(residual) < 1e-7, 'STOP: fixed-work identity');
      }
      const compressed = gzipSync(JSON.stringify({ input: task.input, result }));
      const tracePath = `traces/${current}.json.gz`; assert(!existsSync(resolve(OUTPUT, tracePath)), 'STOP: duplicate identity');
      writeFileSync(resolve(OUTPUT, tracePath), compressed);
      const row = { id: current, profile, workflow, interval, seed, delay: task.input.delay, arm: task.arm, algorithm: task.algorithm,
        inputHash: result.inputHash, deterministicHash: hash(deterministic(result)), metrics: result.metrics, rooms: result.rooms,
        diagnostics: diag, patientHarmVsSystem: base ? patientHarm(base, result) : null,
        violations: result.violations, verification, operations: result.operations, selectionTiming: result.selectionTiming, tracePath, traceSha256: sha(compressed), traceBytes: compressed.length };
      const rowString = JSON.stringify(row) + '\n'; appendFileSync(index, rowString);
      appendFileSync(ledger, JSON.stringify({ status: 'COMPLETED', id: current, traceSha256: row.traceSha256 }) + '\n');
      newBytes += compressed.length + Buffer.byteLength(rowString) + 1024;
      runs++; const cost = processCpu() - beginCpu; costSum += cost; costMaximum = Math.max(costMaximum, cost);
      group[key] = result; rowCounts[task.arm] = (rowCounts[task.arm] ?? 0) + 1;
      if (runs % 168 === 0) {
        const resources = resourceGuard(lock.lockPreparationCpuSeconds);
        save('progress.json', { completedRuns: runs, expectedRuns: 6720, cpuSeconds: processCpu(), wallSeconds: (performance.now() - start) / 1000, newBytesEstimate: newBytes, resources, holdoutRuns: 0 });
        console.log(JSON.stringify({ completedRuns: runs, cpuSeconds: processCpu(), wallSeconds: Math.round((performance.now() - start) / 1000), peakRssMiB: Math.round(resources.peakRssBytes / 1024 ** 2) }));
      }
    }
  }
  assert.equal(runs, 6720); assert.deepEqual(rowCounts, { A_READY: 1200, A_FIFO: 1200, B_PREARRIVAL: 3600, C_NO_COMMITMENTS: 720 });
  assert.equal(controls.length, 1440);
  verifyLock(); const after = verifyProtected();
  save('input-manifest.json', inputManifest); save('control-validation.json', { deterministicControlsPassed: controls.length, controls });
  const resources = resourceGuard(lock.lockPreparationCpuSeconds);
  save('execution-summary.json', { status: 'PASS', completedRuns: runs, startedRuns: runs, rowCounts, before, after,
    completedVisits: runs * 100, completedSteps: runs * 500, cpuSecondsIncludingStartup: processCpu(), wallSeconds: (performance.now() - start) / 1000,
    peakRssBytes: process.resourceUsage().maxRSS * 1024, meanRunCpuSeconds: costSum / runs, maxRunCpuSeconds: costMaximum,
    priorMeasuredCpuSeconds: CONFIG.priorMeasuredCpuSeconds, unmeteredPriorCpuReserveSeconds: CONFIG.unmeteredPriorCpuReserveSeconds,
    resources, node: process.version, holdoutInputsGenerated: 0, holdoutRuns: 0, fallbackCount: 0, invalidActionCount: 0, invariantViolations: 0,
    runIndexSha256: sha(readFileSync(index)), ledgerSha256: sha(readFileSync(ledger)) });
  console.log('PASS: exactly 6720 development runs; holdout untouched');
}
try { main(); } catch (error) {
  save('STOP-failure.json', { status: 'STOP', error: String(error), stack: error instanceof Error ? error.stack : null, current, completedRuns: runs,
    cpuSeconds: processCpu(), peakRssBytes: process.resourceUsage().maxRSS * 1024, holdoutRuns: 0 });
  console.error(error); process.exitCode = 1;
}

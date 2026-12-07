import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { choose, Input, makeInput, ObservedRoom, POLICIES, simulate } from './simulator';
import { statistics } from './experiment';

const config = { patientCount: 6, seed: 20261001, workflow: 'PARTIAL' as const, processingProfile: 'HETEROGENEOUS' as const };
const steps = [{ id: 1, name: 'A', displayOrder: 1 }];
const room = (id: number, prearrival = 0, checkedIn = 0, inProgress = 0): ObservedRoom => ({ id, name: `R${id}`, serviceId: 'A', sortOrder: id, expectedSeconds: 100, prearrival, checkedIn, inProgress });

describe('isolated prearrival accounting', () => {
  it('A counts prearrival; B excludes only prearrival and can pick a different room', () => {
    const rooms = [room(1, 3), room(2, 0, 1, 1)];
    const a = choose(steps, rooms, POLICIES[0]), b = choose(steps, rooms, POLICIES[1]);
    expect(a.candidates.map(c => c.estimatedWaitingSeconds)).toEqual([300, 200]);
    expect(b.candidates.map(c => c.estimatedWaitingSeconds)).toEqual([0, 200]);
    expect(a.selectedRoomId).toBe(2); expect(b.selectedRoomId).toBe(1);
  });
  it('both policies include checked-in and in-progress patients exactly once', () => {
    for (const policy of POLICIES) expect(choose(steps, [room(1, 0, 2, 1)], policy).candidates[0].estimatedWaitingSeconds).toBe(300);
  });
  it('identical observed state without prearrival gives identical candidates and decisions', () => {
    const rooms = [room(1, 0, 1), room(2, 0, 0, 1)];
    expect(choose(steps, rooms, POLICIES[0])).toEqual(choose(steps, rooms, POLICIES[1]));
  });
  it('globally selects across eligible services using room-specific expected time', () => {
    const rooms = [room(1, 0, 2), { ...room(2, 0, 1), serviceId: 'B', expectedSeconds: 500 }];
    const ss = [...steps, { id: 2, name: 'B', displayOrder: 2 }];
    expect(choose(ss, rooms, POLICIES[0]).selectedVisitStepId).toBe(1);
    rooms[1].expectedSeconds = 50;
    expect(choose(ss, rooms, POLICIES[0]).selectedVisitStepId).toBe(2);
  });
  it('retains ETA, display order, room sort order, step ID and room ID tie breaking', () => {
    const ss = [{ id: 9, name: 'A', displayOrder: 2 }, { id: 8, name: 'A', displayOrder: 1 }, { id: 7, name: 'A', displayOrder: 1 }];
    const rooms = [{ ...room(4), sortOrder: 1 }, { ...room(3), sortOrder: 1 }, { ...room(2), sortOrder: 2 }];
    const selected = choose(ss, rooms, POLICIES[0]);
    expect([selected.selectedVisitStepId, selected.selectedRoomId]).toEqual([7, 3]);
    rooms[1].checkedIn = 1;
    expect(choose(ss, rooms, POLICIES[0]).selectedRoomId).toBe(4);
  });
  it.each(['INDEPENDENT', 'SEQUENTIAL', 'PARTIAL'] as const)('S0 policies are identical for %s', workflow => {
    const input = makeInput({ ...config, workflow }, 'S0');
    const { policy: _a, ...a } = simulate(input, POLICIES[0]); const { policy: _b, ...b } = simulate(input, POLICIES[1]);
    expect(a).toEqual(b);
  });
  it('B retains prearrival assignments, issues QR and queues only after consuming it', () => {
    const result = simulate(makeInput(config, 'S3'), POLICIES[1]);
    expect(result.metrics.meanPrearrivalCount).toBeGreaterThan(0);
    expect(result.metrics.positiveDelayAssignments).toBe(30);
    for (const r of result.records) {
      const events = result.events.filter(e => e.patient === r.patient && e.step === r.step);
      expect(events.map(e => e.type)).toEqual(['READY', 'ASSIGNED', 'QR_ISSUED', 'PHYSICAL_ARRIVAL', 'QR_CONSUMED', 'CHECKED_IN', 'QUEUE_ENTER', 'SERVICE_START', 'SERVICE_COMPLETE']);
      expect(r.checked - r.assigned).toBeGreaterThanOrEqual(300000);
      expect(r.start).toBeGreaterThanOrEqual(r.checked);
    }
  });
  it.each(['INDEPENDENT', 'SEQUENTIAL', 'PARTIAL'] as const)('validates unique active assignment and DAG unlocking for %s from events', workflow => {
    const input = makeInput({ ...config, workflow }, 'S4');
    for (const policy of POLICIES) {
      const result = simulate(input, policy); const active = new Set<string>(), done = new Set<string>(), busy = new Set<string>();
      for (const e of result.events) {
        if (e.type === 'ASSIGNED') { expect(active.has(e.patient)).toBe(false); active.add(e.patient); }
        if (e.type === 'READY') for (const dependency of input.scenario.steps.find(s => s.id === e.step)!.dependencies) expect(done.has(`${e.patient}/${dependency}`)).toBe(true);
        if (e.type === 'SERVICE_START') { expect(busy.has(e.room!)).toBe(false); busy.add(e.room!); }
        if (e.type === 'SERVICE_COMPLETE') { expect(active.delete(e.patient)).toBe(true); expect(busy.delete(e.room!)).toBe(true); done.add(`${e.patient}/${e.step}`); }
      }
      expect(active.size).toBe(0); expect(busy.size).toBe(0); expect(done.size).toBe(30);
    }
  });
  it('reproduces exactly and does not mutate paired input samples', () => {
    const input = makeInput(config, 'S4'), before = JSON.stringify(input);
    expect(input).toEqual(makeInput(config, 'S4'));
    expect(simulate(input, POLICIES[0])).toEqual(simulate(input, POLICIES[0]));
    const a = simulate(input, POLICIES[0]), b = simulate(input, POLICIES[1]);
    expect(a.fingerprint).toBe(b.fingerprint); expect(JSON.stringify(input)).toBe(before);
    for (const r of a.records) {
      const other = b.records.find(x => x.patient === r.patient && x.step === r.step)!;
      expect(r.end - r.start).toBe(other.end - other.start); expect(r.checked - r.assigned).toBe(other.checked - other.assigned);
    }
  });
  it('has no future samples in selector input and first choice is invariant to future durations/delays', () => {
    const a = makeInput(config, 'S1'), b = structuredClone(a);
    for (const p of b.scenario.patients) for (const s of b.scenario.steps) { p.serviceDurationsMs[s.id] *= 7; b.delaysMs[`${p.id}/${s.id}`] *= 3; }
    expect(simulate(a, POLICIES[0]).decisions[0]).toEqual(simulate(b, POLICIES[0]).decisions[0]);
    const source = readFileSync(resolve(__dirname, 'simulator.ts'), 'utf8').split('export function choose')[1].split('type Status')[0];
    expect(source).not.toMatch(/serviceDurationsMs|delaysMs|pending|fingerprint/);
  });
  it('rejects incomplete DAGs instead of reporting success', () => {
    const input = makeInput(config, 'S1'); input.scenario.steps[0].dependencies = ['MISSING'];
    expect(() => simulate(input, POLICIES[0])).toThrow('Incomplete');
  });
  it('independently hand-calculates physical wait, READY delay, LOS, throughput and utilization', () => {
    const input: Input = { delay: 'S1', fingerprint: 'fixture', delaysMs: { 'P1/A': 10000, 'P2/A': 10000 }, scenario: {
      schemaVersion: 1, scenarioId: 'fixture', seed: 1, workflow: 'SEQUENTIAL', processingProfile: 'HOMOGENEOUS',
      steps: [{ id: 'A', dependencies: [], expectedAverageProcessTimeSeconds: 100, rooms: ['R1'] }],
      rooms: [{ id: 'R1', serviceId: 'A', sortOrder: 1, expectedAverageProcessTimeSeconds: 100 }],
      patients: ['P1', 'P2'].map(id => ({ id, arrivalTimeMs: 5000, serviceDurationsMs: { A: 100000 } })) } };
    for (const policy of POLICIES) {
      const result = simulate(input, policy), m = result.metrics;
      expect(m.physicalWaitSeconds).toBe(50); expect(m.p95PhysicalWaitSeconds).toBe(100);
      expect(m.readyToServiceSeconds).toBe(60); expect(m.losSeconds).toBe(160);
      expect(m.throughputPerHour).toBeCloseTo(2 * 3600 / 210); expect(m.utilizationPct).toBeCloseTo(200 / 210 * 100);
      expect(m.meanPhysicalQueueLength).toBeCloseTo(100 / 210); expect(m.meanPrearrivalCount).toBeCloseTo(20 / 210);
    }
  });
  it('physical FIFO is check-in order even if earlier assignment arrives later', () => {
    const input = makeInput({ ...config, patientCount: 2 }, 'S1');
    input.scenario.steps = [input.scenario.steps[0]]; input.scenario.rooms = [input.scenario.rooms[0]];
    input.delaysMs['P001/SERVICE_A'] = 200000; input.delaysMs['P002/SERVICE_A'] = 1000;
    expect(simulate(input, POLICIES[0]).records[0].patient).toBe('P002');
  });
  it('paired Student-t statistics use run replications and correct direction', () => {
    const a = Array.from({ length: 30 }, () => 100), b = a.map((x, i) => x + i - 15);
    const s = statistics(a, b);
    expect(s.meanDelta).toBe(-0.5); expect(s.n).toBe(30); expect(s.sdDelta).toBeCloseTo(Math.sqrt(77.5));
    expect(s.ci95Low).toBeCloseTo(-.5 - 2.045229642132703 * Math.sqrt(77.5 / 30));
    expect([s.bWins, s.ties, s.aWins]).toEqual([15, 1, 14]);
  });
  it('production, benchmark, existing AI research and historical artifacts match the pre-work baseline', () => {
    const baseline = JSON.parse(readFileSync(resolve(__dirname, '../../../../..', 'docs/benchmark-results/prearrival-research-v1/protected-before.json'), 'utf8').replace(/^\uFEFF/, '')) as { path: string; sha256: string }[];
    expect(baseline.length).toBeGreaterThan(50);
    for (const file of baseline) expect(createHash('sha256').update(readFileSync(file.path)).digest('hex').toUpperCase()).toBe(file.sha256);
  });
});

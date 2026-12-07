import { createHash } from 'node:crypto';
import { MinEstimatedWaitingTimeStrategy } from '../../routing/strategies/min-estimated-waiting-time.strategy';
import { RoutingCandidate } from '../../routing/strategies/routing-strategy.interface';
import { generateBenchmarkScenario } from '../benchmark/benchmark-scenario.generator';
import { BenchmarkConfig, BenchmarkScenario } from '../benchmark/benchmark.types';
import { SeededRng } from '../engine/rng';

export const VERSION = 'prearrival-research-v1';
export const POLICIES = ['SYSTEM_WITH_PREARRIVAL', 'SYSTEM_WITHOUT_PREARRIVAL'] as const;
export type Policy = typeof POLICIES[number];
export const DELAYS = ['S0', 'S1', 'S2', 'S3', 'S4'] as const;
export type Delay = typeof DELAYS[number];
export interface Input { scenario: BenchmarkScenario; delay: Delay; delaysMs: Record<string, number>; fingerprint: string; }
export const key = (patient: string, step: string) => `${patient}/${step}`;
export function makeInput(config: BenchmarkConfig, delay: Delay): Input {
  const scenario = generateBenchmarkScenario(config);
  const rng = new SeededRng(config.seed);
  const delaysMs: Record<string, number> = {};
  for (const p of scenario.patients) for (const s of scenario.steps) {
    const id = key(p.id, s.id);
    // Predeclared equal mixture, independent keyed streams; no outcome tuning.
    const component = delay === 'S4' ? 1 + Math.floor(rng.float(`delay-mixture:${id}`) * 3) : Number(delay[1]);
    const bounds = [[0, 0], [30, 60], [120, 300], [300, 900]][component];
    delaysMs[id] = Math.round(rng.uniform(`check-in-delay:${id}`, bounds[0], bounds[1]) * 1000);
  }
  return { scenario, delay, delaysMs, fingerprint: createHash('sha256').update(JSON.stringify({ scenario, delay, delaysMs })).digest('hex') };
}

export interface ObservedRoom { id: number; name: string; serviceId: string; sortOrder: number; expectedSeconds: number; prearrival: number; checkedIn: number; inProgress: number; }
export interface ObservedStep { id: number; name: string; displayOrder: number; }
// This boundary deliberately has no access to patients, event schedules or random samples.
export function choose(steps: ObservedStep[], rooms: ObservedRoom[], policy: Policy) {
  const candidates: RoutingCandidate[] = steps.flatMap(s => rooms.filter(r => r.serviceId === s.name).map(r => {
    const waitingCount = r.checkedIn + (policy === POLICIES[0] ? r.prearrival : 0);
    return { visitStepId: s.id, visitStepDisplayOrder: s.displayOrder,
      room: { id: r.id, roomNumber: r.name, sortOrder: r.sortOrder },
      inServiceCount: r.inProgress, waitingCount, effectiveAverageProcessTimeSeconds: r.expectedSeconds,
      estimatedWaitingSeconds: (waitingCount + r.inProgress) * r.expectedSeconds };
  }));
  if (!candidates.length) throw new Error('No eligible step-room candidate');
  return { ...new MinEstimatedWaitingTimeStrategy().select(candidates), candidates };
}

type Status = 'LOCKED' | 'READY' | 'WAITING' | 'CHECKED_IN' | 'IN_PROGRESS' | 'COMPLETED';
interface Step { status: Status; ready: number; assigned?: number; checked?: number; start?: number; room?: number; }
export interface Event { t: number; type: string; patient: string; step?: string; room?: string; }
export interface RecordRow { patient: string; step: string; room: string; ready: number; assigned: number; checked: number; start: number; end: number; }
export interface Decision { t: number; patient: string; step: string; room: string; alternateStep: string; alternateRoom: string; }
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const assert = (value: unknown, message: string): void => { if (!value) throw new Error(message); };

export function simulate(input: Input, policy: Policy) {
  const sc = input.scenario;
  assert(sc.patients.length > 0 && sc.rooms.length > 0 && sc.steps.length > 0, 'Empty scenario');
  const states = sc.patients.map(() => sc.steps.map((): Step => ({ status: 'LOCKED', ready: 0 })));
  const arrived = new Set<number>(); const completed = new Set<number>();
  const rooms = sc.rooms.map((r, i) => ({ ...r, index: i, pre: new Set<string>(), queue: [] as [number, number][], active: undefined as [number, number] | undefined, busy: 0, assigned: 0 }));
  const events: Event[] = []; const records: RecordRow[] = []; const decisions: Decision[] = [];
  let now = Math.min(...sc.patients.map(p => p.arrivalTimeMs)); const origin = now;
  let sequence = 0, queueArea = 0, preArea = 0, maxQueue = 0, maxPre = 0, imbalanceArea = 0;
  type Scheduled = { t: number; rank: number; seq: number; type: 'ARRIVAL' | 'CHECKIN' | 'COMPLETE'; p: number; s?: number; r?: number; };
  const pending: Scheduled[] = sc.patients.map((p, i) => ({ t: p.arrivalTimeMs, rank: 2, seq: sequence++, type: 'ARRIVAL', p: i }));
  const emit = (type: string, p: number, s?: number, r?: number) => events.push({ t: now, type, patient: sc.patients[p].id, ...(s === undefined ? {} : { step: sc.steps[s].id }), ...(r === undefined ? {} : { room: rooms[r].id }) });
  const schedule = (type: Scheduled['type'], t: number, p: number, s: number, r: number) => pending.push({ type, t, p, s, r, rank: type === 'COMPLETE' ? 0 : 1, seq: sequence++ });
  const unlock = (p: number) => sc.steps.forEach((d, s) => {
    if (states[p][s].status === 'LOCKED' && d.dependencies.every(id => states[p][sc.steps.findIndex(x => x.id === id)]?.status === 'COMPLETED')) {
      states[p][s] = { status: 'READY', ready: now }; emit('READY', p, s);
    }
  });
  const checkin = (p: number, s: number, r: number) => {
    const step = states[p][s]; assert(step.status === 'WAITING' && step.room === r, 'Invalid check-in');
    assert(rooms[r].pre.delete(key(sc.patients[p].id, sc.steps[s].id)), 'Missing active prearrival assignment');
    emit('PHYSICAL_ARRIVAL', p, s, r); emit('QR_CONSUMED', p, s, r);
    step.status = 'CHECKED_IN'; step.checked = now; emit('CHECKED_IN', p, s, r);
    rooms[r].queue.push([p, s]); emit('QUEUE_ENTER', p, s, r);
  };
  const route = (p: number) => {
    if (states[p].some(s => ['WAITING', 'CHECKED_IN', 'IN_PROGRESS'].includes(s.status))) return;
    const eligible = sc.steps.flatMap((s, i) => states[p][i].status === 'READY' ? [{ id: p * sc.steps.length + i + 1, name: s.id, displayOrder: i + 1 }] : []);
    if (!eligible.length) return;
    const observed = rooms.map((r, i): ObservedRoom => ({ id: i + 1, name: r.id, serviceId: r.serviceId, sortOrder: r.sortOrder, expectedSeconds: r.expectedAverageProcessTimeSeconds, prearrival: r.pre.size, checkedIn: r.queue.length, inProgress: r.active ? 1 : 0 }));
    const selected = choose(eligible, observed, policy);
    const alternate = choose(eligible, observed, policy === POLICIES[0] ? POLICIES[1] : POLICIES[0]);
    const s = (selected.selectedVisitStepId - 1) % sc.steps.length, r = selected.selectedRoomId - 1;
    decisions.push({ t: now, patient: sc.patients[p].id, step: sc.steps[s].id, room: rooms[r].id,
      alternateStep: sc.steps[(alternate.selectedVisitStepId - 1) % sc.steps.length].id, alternateRoom: rooms[alternate.selectedRoomId - 1].id });
    const step = states[p][s]; assert(step.status === 'READY', 'Invalid assignment transition');
    step.status = 'WAITING'; step.assigned = now; step.room = r;
    rooms[r].pre.add(key(sc.patients[p].id, sc.steps[s].id)); rooms[r].assigned++;
    emit('ASSIGNED', p, s, r); emit('QR_ISSUED', p, s, r);
    const delay = input.delaysMs[key(sc.patients[p].id, sc.steps[s].id)]; assert(Number.isFinite(delay) && delay >= 0, 'Invalid delay');
    // Zero-delay check-in is synchronous before another routing decision: S0 has zero prearrival exposure.
    if (delay === 0) checkin(p, s, r); else schedule('CHECKIN', now + delay, p, s, r);
  };
  while (pending.length) {
    pending.sort((a, b) => a.t - b.t || a.rank - b.rank || a.seq - b.seq);
    const next = pending[0].t; assert(next >= now, 'Time reversed');
    const q = rooms.reduce((n, r) => n + r.queue.length, 0), pre = rooms.reduce((n, r) => n + r.pre.size, 0);
    queueArea += q * (next - now); preArea += pre * (next - now);
    const loads = rooms.map(r => (r.pre.size + r.queue.length + Number(!!r.active)) * r.expectedAverageProcessTimeSeconds);
    imbalanceArea += Math.sqrt(mean(loads.map(x => (x - mean(loads)) ** 2))) * (next - now);
    now = next;
    // Complete all existing same-time events before routing, ordered completion/check-in/arrival then insertion.
    const batch = pending.splice(0, pending.findIndex(e => e.t !== now) < 0 ? pending.length : pending.findIndex(e => e.t !== now));
    for (const e of batch) {
      const p = e.p;
      if (e.type === 'ARRIVAL') { assert(!arrived.has(p), 'Duplicate arrival'); arrived.add(p); emit('VISIT_ARRIVAL', p); unlock(p); }
      else if (e.type === 'CHECKIN') checkin(p, e.s!, e.r!);
      else {
        const s = e.s!, r = e.r!, step = states[p][s];
        assert(step.status === 'IN_PROGRESS' && rooms[r].active?.[0] === p && rooms[r].active?.[1] === s, 'Invalid completion');
        rooms[r].busy += now - step.start!; rooms[r].active = undefined; step.status = 'COMPLETED'; emit('SERVICE_COMPLETE', p, s, r);
        records.push({ patient: sc.patients[p].id, step: sc.steps[s].id, room: rooms[r].id, ready: step.ready, assigned: step.assigned!, checked: step.checked!, start: step.start!, end: now });
        unlock(p);
        if (states[p].every(x => x.status === 'COMPLETED')) { completed.add(p); emit('VISIT_COMPLETE', p); }
      }
    }
    for (const p of [...arrived].sort((a, b) => a - b)) route(p);
    maxQueue = Math.max(maxQueue, rooms.reduce((n, r) => n + r.queue.length, 0));
    maxPre = Math.max(maxPre, rooms.reduce((n, r) => n + r.pre.size, 0));
    for (const r of rooms) if (!r.active && r.queue.length) {
      const [p, s] = r.queue.shift()!; const step = states[p][s];
      assert(step.status === 'CHECKED_IN' && step.checked! <= now, 'Service before check-in');
      step.status = 'IN_PROGRESS'; step.start = now; r.active = [p, s]; emit('SERVICE_START', p, s, r.index);
      const duration = sc.patients[p].serviceDurationsMs[sc.steps[s].id]; assert(Number.isFinite(duration) && duration > 0, 'Invalid service duration');
      schedule('COMPLETE', now + duration, p, s, r.index);
    }
    for (const p of arrived) assert(states[p].filter(s => ['WAITING', 'CHECKED_IN', 'IN_PROGRESS'].includes(s.status)).length <= 1, 'Duplicate active assignment');
    for (const r of rooms) assert(r.pre.size + r.queue.length + Number(!!r.active) === states.reduce((n, ss) => n + ss.filter(s => s.room === r.index && ['WAITING', 'CHECKED_IN', 'IN_PROGRESS'].includes(s.status)).length, 0), 'Assignment accounting mismatch');
  }
  assert(completed.size === sc.patients.length, `Incomplete visits: ${completed.size}/${sc.patients.length}`);
  assert(records.length === sc.patients.length * sc.steps.length, 'Incomplete service records');
  const windowMs = now - origin, waits = records.map(r => r.start - r.checked).sort((a, b) => a - b);
  const los = sc.patients.map(p => events.find(e => e.type === 'VISIT_COMPLETE' && e.patient === p.id)!.t - p.arrivalTimeMs);
  const metrics = {
    physicalWaitSeconds: mean(waits) / 1000, p95PhysicalWaitSeconds: waits[Math.ceil(.95 * waits.length) - 1] / 1000,
    readyToServiceSeconds: mean(records.map(r => r.start - r.ready)) / 1000, losSeconds: mean(los) / 1000,
    throughputPerHour: completed.size * 3600000 / windowMs, utilizationPct: rooms.reduce((n, r) => n + r.busy, 0) / (rooms.length * windowMs) * 100,
    assignmentDelaySeconds: mean(records.map(r => r.checked - r.assigned)) / 1000,
    completedVisits: completed.size, incompleteVisits: sc.patients.length - completed.size, routingDecisions: decisions.length,
    prearrivalAssignments: records.length, positiveDelayAssignments: records.filter(r => r.checked > r.assigned).length,
    meanPrearrivalCount: preArea / windowMs, maxPrearrivalCount: maxPre, meanPhysicalQueueLength: queueArea / windowMs, maxPhysicalQueueLength: maxQueue,
    sameStatePairDisagreementRate: mean(decisions.map(d => Number(d.step !== d.alternateStep || d.room !== d.alternateRoom))),
    sameStateRoomDisagreementRate: mean(decisions.map(d => Number(d.room !== d.alternateRoom))),
    workloadImbalanceSeconds: imbalanceArea / windowMs,
  };
  for (const value of Object.values(metrics)) assert(Number.isFinite(value) && value >= 0, 'Invalid metric');
  return { version: VERSION, seed: sc.seed, workflow: sc.workflow, processingProfile: sc.processingProfile, delay: input.delay, policy, patientCount: sc.patients.length,
    fingerprint: input.fingerprint, windowMs, metrics, rooms: rooms.map(r => ({ id: r.id, assignments: r.assigned, busyMs: r.busy, utilizationPct: r.busy / windowMs * 100 })), events, records, decisions };
}
export type Result = ReturnType<typeof simulate>;

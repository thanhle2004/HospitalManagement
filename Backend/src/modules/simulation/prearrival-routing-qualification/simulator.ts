import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { BenchmarkAlgorithm } from '../benchmark/benchmark.types';
import { Input, key } from '../prearrival-research/simulator';
import { Arm, PolicyAdapter } from './policies';

export const VERSION = 'routing-lifecycle-qualification-v1';
export const hash = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
export function ensure(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
export const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
export const p95 = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.ceil(.95 * xs.length) - 1];
export type EventType = 'ARRIVAL' | 'READY' | 'ASSIGNED' | 'QR_ISSUED' | 'QR_CONSUMED' | 'CHECKED_IN' | 'QUEUE_ENTER' | 'START' | 'COMPLETE' | 'VISIT_COMPLETE';
export interface Event { t: number; type: EventType; p: number; s?: number; r?: number; }
export interface RecordRow { p: number; s: number; r: number; ready: number; assigned: number; checked: number; start: number; end: number; }
type Status = 'LOCKED' | 'READY' | 'WAITING' | 'CHECKED_IN' | 'IN_PROGRESS' | 'COMPLETED';
interface Step { status: Status; ready: number; assigned?: number; checked?: number; start?: number; room?: number; }
interface Item { p: number; s: number; }
export interface Token { p: number; s: number; r: number; used: boolean; }
export function consumeQR(token: Token | undefined, p: number, s: number, r: number, status: Status): void {
  ensure(token && !token.used && token.p === p && token.s === s && token.r === r && status === 'WAITING', 'Invalid QR check-in');
  token.used = true;
}

export function validateInput(input: Input): void {
  const sc = input.scenario;
  ensure(sc.steps.length && sc.rooms.length && sc.patients.length, 'Empty input');
  for (const xs of [sc.steps, sc.rooms, sc.patients]) ensure(new Set(xs.map(x => x.id)).size === xs.length, 'Duplicate identity');
  ensure(sc.patients.every((p, i) => Number.isSafeInteger(p.arrivalTimeMs) && p.arrivalTimeMs >= 0 && (!i || p.arrivalTimeMs >= sc.patients[i - 1].arrivalTimeMs)), 'Invalid arrival order');
  const done = new Set<string>();
  for (let n = 0; n < sc.steps.length; n++) for (const s of sc.steps) if (s.dependencies.every(d => done.has(d))) done.add(s.id);
  ensure(done.size === sc.steps.length, 'Invalid DAG');
  for (const s of sc.steps) ensure(sc.rooms.some(r => r.serviceId === s.id), 'No compatible room');
  for (const r of sc.rooms) ensure(sc.steps.some(s => s.id === r.serviceId) && Number.isFinite(r.expectedAverageProcessTimeSeconds) && r.expectedAverageProcessTimeSeconds > 0 && Number.isFinite(r.sortOrder), 'Invalid room');
  for (const p of sc.patients) for (const s of sc.steps) {
    ensure(Number.isSafeInteger(p.serviceDurationsMs[s.id]) && p.serviceDurationsMs[s.id] > 0, 'Invalid duration');
    const d = input.delaysMs[key(p.id, s.id)]; ensure(Number.isSafeInteger(d) && d >= 0, 'Invalid delay');
  }
}

export function simulate(input: Input, algorithm: BenchmarkAlgorithm, arm: Arm) {
  validateInput(input);
  const before = hash(input), sc = input.scenario, delayed = arm === 'B_PREARRIVAL' || arm === 'C_NO_COMMITMENTS';
  const policy = new PolicyAdapter(algorithm, arm, sc.seed);
  const states: Step[][] = sc.patients.map(() => sc.steps.map(() => ({ status: 'LOCKED', ready: 0 })));
  const arrived = new Set<number>(), completed = new Set<number>(), tokens = new Map<string, Token>();
  const rooms = sc.rooms.map((r, index) => ({ ...r, index, serviceIndex: sc.steps.findIndex(s => s.id === r.serviceId),
    pre: new Set<string>(), queue: [] as Item[], active: undefined as Item | undefined,
    preAreaMs: 0, queueAreaMs: 0, busyMs: 0, maxPre: 0, maxQueue: 0, assignments: 0 }));
  const events: Event[] = [], records: RecordRow[] = [];
  const decisions: Array<{ t: number; p: number; s: number; r: number }> = [], selectMs: number[] = [];
  let now = sc.patients[0].arrivalTimeMs, seq = 0, operations = 0;
  const origin = now;
  type Scheduled = { t: number; type: 'ARRIVAL' | 'CHECKIN' | 'COMPLETE'; p: number; s?: number; r?: number; seq: number; };
  const pending: Scheduled[] = sc.patients.map((p, i) => ({ t: p.arrivalTimeMs, type: 'ARRIVAL', p: i, seq: seq++ }));
  const emit = (type: EventType, p: number, s?: number, r?: number) => events.push({ t: now, type, p, ...(s === undefined ? {} : { s }), ...(r === undefined ? {} : { r }) });
  const peak = () => { for (const r of rooms) { r.maxPre = Math.max(r.maxPre, r.pre.size); r.maxQueue = Math.max(r.maxQueue, r.queue.length); } };
  const unlock = (p: number) => sc.steps.forEach((d, s) => {
    if (states[p][s].status === 'LOCKED' && d.dependencies.every(id => states[p][sc.steps.findIndex(x => x.id === id)].status === 'COMPLETED')) {
      states[p][s] = { status: 'READY', ready: now }; emit('READY', p, s);
    }
  });
  const checkin = (p: number, s: number, r: number) => {
    const step = states[p][s], id = `${p}/${s}`;
    ensure(step.room === r && step.status === 'WAITING', 'Invalid check-in room/state');
    if (delayed) { consumeQR(tokens.get(id), p, s, r, step.status); emit('QR_CONSUMED', p, s, r); }
    ensure(rooms[r].pre.delete(id), 'Missing commitment');
    step.status = 'CHECKED_IN'; step.checked = now; emit('CHECKED_IN', p, s, r);
    rooms[r].queue.push({ p, s }); emit('QUEUE_ENTER', p, s, r); peak();
  };
  const route = (p: number) => {
    if (states[p].some(s => ['WAITING', 'CHECKED_IN', 'IN_PROGRESS'].includes(s.status))) return;
    const eligible = states[p].flatMap((s, index) => s.status === 'READY' ? [{ index, displayOrder: index + 1 }] : []);
    if (!eligible.length) return;
    const observed = rooms.map(r => ({ index: r.index, serviceIndex: r.serviceIndex, sortOrder: r.sortOrder,
      expectedSeconds: r.expectedAverageProcessTimeSeconds, pre: r.pre.size, queue: r.queue.length, active: Number(!!r.active) }));
    const t = performance.now(); const chosen = policy.select(eligible, observed); selectMs.push(performance.now() - t);
    const s = chosen.step, r = chosen.room, step = states[p][s];
    ensure(step.status === 'READY' && rooms[r].serviceIndex === s, 'Invalid routing eligibility');
    ensure(sc.steps[s].dependencies.every(id => states[p][sc.steps.findIndex(d => d.id === id)].status === 'COMPLETED'), 'DAG violation');
    decisions.push({ t: now, p, s, r }); step.status = 'WAITING'; step.assigned = now; step.room = r;
    rooms[r].pre.add(`${p}/${s}`); rooms[r].assignments++; emit('ASSIGNED', p, s, r);
    // Immediate arms have no positive-duration pre-arrival state or QR lifecycle.
    if (delayed) { tokens.set(`${p}/${s}`, { p, s, r, used: false }); emit('QR_ISSUED', p, s, r); peak(); }
    const delay = delayed ? input.delaysMs[key(sc.patients[p].id, sc.steps[s].id)] : 0;
    if (delay === 0) checkin(p, s, r);
    else pending.push({ t: now + delay, type: 'CHECKIN', p, s, r, seq: seq++ });
  };
  while (pending.length) {
    ensure(++operations <= 1_000_000, 'Operation cap');
    const rank = { COMPLETE: 0, CHECKIN: 1, ARRIVAL: 2 };
    pending.sort((a, b) => a.t - b.t || rank[a.type] - rank[b.type] ||
      (arm === 'A_READY' && a.type === 'COMPLETE' && b.type === 'COMPLETE' ? a.r! - b.r! : a.seq - b.seq));
    const next = pending[0].t; ensure(next >= now, 'Time reversal');
    for (const r of rooms) { r.preAreaMs += r.pre.size * (next - now); r.queueAreaMs += r.queue.length * (next - now); if (r.active) r.busyMs += next - now; }
    now = next;
    const batch = pending.splice(0, pending.findIndex(e => e.t !== now) < 0 ? pending.length : pending.findIndex(e => e.t !== now));
    for (const e of batch) {
      if (e.type === 'ARRIVAL') { ensure(!arrived.has(e.p), 'Duplicate arrival'); arrived.add(e.p); emit('ARRIVAL', e.p); unlock(e.p); }
      else if (e.type === 'CHECKIN') checkin(e.p, e.s!, e.r!);
      else {
        const p = e.p, s = e.s!, r = e.r!, step = states[p][s];
        ensure(step.status === 'IN_PROGRESS' && rooms[r].active?.p === p && rooms[r].active?.s === s, 'Invalid completion');
        rooms[r].active = undefined; step.status = 'COMPLETED'; emit('COMPLETE', p, s, r);
        records.push({ p, s, r, ready: step.ready, assigned: step.assigned!, checked: step.checked!, start: step.start!, end: now });
        unlock(p);
        if (states[p].every(s => s.status === 'COMPLETED')) { completed.add(p); emit('VISIT_COMPLETE', p); }
      }
    }
    for (const p of [...arrived].sort((a, b) => a - b)) route(p);
    for (const r of rooms) if (!r.active && r.queue.length) {
      if (arm === 'A_READY') r.queue.sort((a, b) => states[a.p][a.s].ready - states[b.p][b.s].ready); // stable insertion ties
      const item = r.queue.shift()!, step = states[item.p][item.s];
      ensure(step.status === 'CHECKED_IN' && step.checked! <= now, 'Service before check-in');
      step.status = 'IN_PROGRESS'; step.start = now; r.active = item; emit('START', item.p, item.s, r.index);
      pending.push({ t: now + sc.patients[item.p].serviceDurationsMs[sc.steps[item.s].id], type: 'COMPLETE', ...item, r: r.index, seq: seq++ });
    }
    for (const p of arrived) ensure(states[p].filter(s => ['WAITING', 'CHECKED_IN', 'IN_PROGRESS'].includes(s.status)).length <= 1, 'Duplicate active assignment');
    for (const r of rooms) ensure(r.pre.size + r.queue.length + Number(!!r.active) === states.reduce((n, ss) => n + ss.filter(s => s.room === r.index && ['WAITING', 'CHECKED_IN', 'IN_PROGRESS'].includes(s.status)).length, 0), 'Workload accounting violation');
  }
  ensure(completed.size === sc.patients.length && records.length === sc.patients.length * sc.steps.length, 'Incomplete run');
  ensure([...tokens.values()].every(t => t.used), 'Unconsumed token');
  ensure(hash(input) === before, 'Input mutation');
  const windowMs = now - origin, waits = records.map(r => (r.start - r.checked) / 1000);
  const los = sc.patients.map((p, i) => (events.find(e => e.type === 'VISIT_COMPLETE' && e.p === i)!.t - p.arrivalTimeMs) / 1000);
  const metrics = { meanPhysicalWaitSeconds: mean(waits), p95PhysicalWaitSeconds: p95(waits), meanLosSeconds: mean(los), p95LosSeconds: p95(los),
    meanReadyToServiceSeconds: mean(records.map(r => (r.start - r.ready) / 1000)), throughputPerHour: completed.size * 3_600_000 / windowMs,
    utilizationPct: rooms.reduce((n, r) => n + r.busyMs, 0) / (rooms.length * windowMs) * 100,
    meanCommitments: rooms.reduce((n, r) => n + r.preAreaMs, 0) / windowMs,
    meanPhysicalQueue: rooms.reduce((n, r) => n + r.queueAreaMs, 0) / windowMs };
  ensure(Object.values(metrics).every(v => Number.isFinite(v) && v >= 0), 'Invalid metric');
  return { version: VERSION, algorithm, arm, inputHash: before, seed: sc.seed, windowMs, metrics, events, records, decisions,
    violations: 0, operations, selectionTiming: { count: selectMs.length, p95Ms: p95(selectMs), maxMs: Math.max(...selectMs) },
    rooms: rooms.map(r => ({ id: r.id, serviceId: r.serviceId, assignments: r.assignments, busyMs: r.busyMs, preAreaMs: r.preAreaMs, queueAreaMs: r.queueAreaMs,
      maxPre: r.maxPre, maxQueue: r.maxQueue, utilizationPct: r.busyMs / windowMs * 100 })) };
}
export type Result = ReturnType<typeof simulate>;
export function deterministic(result: Result) { const { selectionTiming: _timing, ...rest } = result; return rest; }

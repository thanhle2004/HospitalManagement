import { Input } from '../prearrival-research/simulator';
import { Result, ensure } from './simulator';

/** Independent event consumer: no scheduler, policy adapter or simulator metric helpers. */
export function replay(input: Input, result: Result) {
  const sc = input.scenario;
  type State = { status: string; ready?: number; assigned?: number; checked?: number; start?: number; r?: number; issued?: boolean; consumed?: boolean; };
  const states: State[][] = sc.patients.map(() => sc.steps.map(() => ({ status: 'LOCKED' })));
  const arrived = new Set<number>(), visits = new Set<number>();
  const rooms = sc.rooms.map(() => ({ pre: new Set<string>(), queue: [] as string[], active: '', preArea: 0, queueArea: 0, busy: 0, maxPre: 0, maxQueue: 0, assignments: 0 }));
  const waits: number[] = [], readyWaits: number[] = [], los: number[] = [];
  const records: Result['records'] = [], decisions: Result['decisions'] = [];
  let last = sc.patients[0].arrivalTimeMs;
  const delayed = result.arm === 'B_PREARRIVAL' || result.arm === 'C_NO_COMMITMENTS';
  for (const e of result.events) {
    ensure(Number.isSafeInteger(e.t) && e.t >= last, 'Replay time order');
    for (const r of rooms) { r.preArea += r.pre.size * (e.t - last); r.queueArea += r.queue.length * (e.t - last); if (r.active) r.busy += e.t - last; }
    last = e.t;
    ensure(sc.patients[e.p], 'Replay patient');
    const state = e.s === undefined ? undefined : states[e.p][e.s];
    const room = e.r === undefined ? undefined : rooms[e.r], id = `${e.p}/${e.s}`;
    if (e.type === 'ARRIVAL') { ensure(!arrived.has(e.p) && e.t === sc.patients[e.p].arrivalTimeMs, 'Replay arrival'); arrived.add(e.p); }
    else if (e.type === 'VISIT_COMPLETE') {
      ensure(!visits.has(e.p) && states[e.p].every(s => s.status === 'COMPLETED'), 'Replay visit completion');
      visits.add(e.p); los.push((e.t - sc.patients[e.p].arrivalTimeMs) / 1000);
    } else {
      ensure(state && arrived.has(e.p), 'Replay step identity');
      if (e.type === 'READY') {
        ensure(state.status === 'LOCKED' && sc.steps[e.s!].dependencies.every(id => states[e.p][sc.steps.findIndex(s => s.id === id)].status === 'COMPLETED'), 'Replay DAG');
        state.status = 'READY'; state.ready = e.t;
      } else {
        ensure(room && sc.rooms[e.r!].serviceId === sc.steps[e.s!].id, 'Replay compatibility');
        if (e.type === 'ASSIGNED') {
          ensure(state.status === 'READY' && !states[e.p].some(s => ['WAITING', 'CHECKED_IN', 'IN_PROGRESS'].includes(s.status)), 'Replay active assignment');
          state.status = 'WAITING'; state.assigned = e.t; state.r = e.r; room.pre.add(id); room.assignments++;
          decisions.push({ t: e.t, p: e.p, s: e.s!, r: e.r! });
        } else {
          ensure(state.r === e.r, 'Replay assigned room');
          if (e.type === 'QR_ISSUED') { ensure(delayed && state.status === 'WAITING' && !state.issued, 'Replay QR issue'); state.issued = true; }
          else if (e.type === 'QR_CONSUMED') { ensure(delayed && state.status === 'WAITING' && state.issued && !state.consumed, 'Replay QR consumption'); state.consumed = true; }
          else if (e.type === 'CHECKED_IN') {
            ensure(state.status === 'WAITING' && (!delayed || state.consumed), 'Replay check-in');
            const expected = delayed ? input.delaysMs[`${sc.patients[e.p].id}/${sc.steps[e.s!].id}`] : 0;
            ensure(e.t - state.assigned! === expected && room.pre.delete(id), 'Replay delay/commitment');
            state.status = 'CHECKED_IN'; state.checked = e.t;
          } else if (e.type === 'QUEUE_ENTER') { ensure(state.status === 'CHECKED_IN' && state.checked === e.t && !room.queue.includes(id), 'Replay queue entry'); room.queue.push(id); }
          else if (e.type === 'START') {
            ensure(state.status === 'CHECKED_IN' && !room.active, 'Replay service eligibility');
            if (result.arm === 'A_READY') room.queue.sort((a, b) => { const [pa, sa] = a.split('/').map(Number), [pb, sb] = b.split('/').map(Number); return states[pa][sa].ready! - states[pb][sb].ready!; });
            ensure(room.queue.shift() === id, 'Replay FIFO/READY order');
            room.active = id; state.status = 'IN_PROGRESS'; state.start = e.t;
            waits.push((e.t - state.checked!) / 1000); readyWaits.push((e.t - state.ready!) / 1000);
          } else if (e.type === 'COMPLETE') {
            ensure(state.status === 'IN_PROGRESS' && room.active === id && e.t - state.start! === sc.patients[e.p].serviceDurationsMs[sc.steps[e.s!].id], 'Replay service completion');
            room.active = ''; state.status = 'COMPLETED';
            records.push({ p: e.p, s: e.s!, r: e.r!, ready: state.ready!, assigned: state.assigned!, checked: state.checked!, start: state.start!, end: e.t });
          } else throw new Error('Replay unknown event');
        }
      }
    }
    for (const r of rooms) { r.maxPre = Math.max(r.maxPre, r.pre.size); r.maxQueue = Math.max(r.maxQueue, r.queue.length); }
  }
  ensure(visits.size === sc.patients.length && records.length === sc.patients.length * sc.steps.length && rooms.every(r => !r.active && !r.queue.length && !r.pre.size), 'Replay incomplete');
  const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const quantile = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.ceil(xs.length * .95) - 1];
  const window = last - sc.patients[0].arrivalTimeMs;
  const metrics = { meanPhysicalWaitSeconds: avg(waits), p95PhysicalWaitSeconds: quantile(waits), meanLosSeconds: avg(los), p95LosSeconds: quantile(los),
    meanReadyToServiceSeconds: avg(readyWaits), throughputPerHour: visits.size * 3_600_000 / window,
    utilizationPct: rooms.reduce((n, r) => n + r.busy, 0) / (rooms.length * window) * 100,
    meanCommitments: rooms.reduce((n, r) => n + r.preArea, 0) / window, meanPhysicalQueue: rooms.reduce((n, r) => n + r.queueArea, 0) / window };
  const close = (a: number, b: number) => ensure(Math.abs(a - b) <= 1e-8 * Math.max(1, Math.abs(a)), 'Replay metric mismatch');
  for (const k of Object.keys(metrics) as (keyof typeof metrics)[]) close(metrics[k], result.metrics[k]);
  close(window, result.windowMs);
  ensure(JSON.stringify(records) === JSON.stringify(result.records) && JSON.stringify(decisions) === JSON.stringify(result.decisions), 'Replay record/decision mismatch');
  rooms.forEach((r, i) => { const out = result.rooms[i]; close(r.busy, out.busyMs); close(r.preArea, out.preAreaMs); close(r.queueArea, out.queueAreaMs); close(r.maxQueue, out.maxQueue);
    // Immediate-arm symbolic ASSIGNED/CHECKED_IN events occupy zero time and do not count as pre-arrival peaks.
    if (delayed) close(r.maxPre, out.maxPre); close(r.assignments, out.assignments); });
  return { completeVisits: visits.size, serviceRecords: records.length, checkedEvents: result.events.length, metricsMatched: true, invariantsPassed: true };
}

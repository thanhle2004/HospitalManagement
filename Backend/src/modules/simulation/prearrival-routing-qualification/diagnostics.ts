import { Input } from '../prearrival-research/simulator';
import { Result, ensure } from './simulator';

/** Diagnostics derived after the run; never visible to routing. Units: milliseconds unless named otherwise. */
export function diagnostics(input: Input, result: Result) {
  const rooms = input.scenario.rooms.map(r => ({ service: r.serviceId, pre: 0, queue: 0, busy: 0, idleWithCommitmentsMs: 0 }));
  let time = input.scenario.patients[0].arrivalTimeMs, commitmentImbalanceAreaMs = 0, queueImbalanceAreaMs = 0;
  const area = (field: 'pre' | 'queue') => input.scenario.steps.reduce((n, s) => {
    const counts = rooms.filter(r => r.service === s.id).map(r => r[field]);
    if (counts.length < 2) return n;
    const avg = counts.reduce((a, b) => a + b, 0) / counts.length;
    return n + counts.reduce((a, b) => a + Math.abs(b - avg), 0) * 2 / counts.length;
  }, 0) / input.scenario.steps.length;
  for (const e of result.events) {
    const dt = e.t - time; commitmentImbalanceAreaMs += area('pre') * dt; queueImbalanceAreaMs += area('queue') * dt;
    for (const r of rooms) if (!r.busy && r.pre > 0) r.idleWithCommitmentsMs += dt;
    time = e.t;
    if (e.r === undefined) continue;
    const r = rooms[e.r];
    if (e.type === 'ASSIGNED') r.pre++;
    if (e.type === 'CHECKED_IN') r.pre--;
    if (e.type === 'QUEUE_ENTER') r.queue++;
    if (e.type === 'START') { r.queue--; r.busy++; }
    if (e.type === 'COMPLETE') r.busy--;
    ensure(r.pre >= 0 && r.queue >= 0 && r.busy >= 0 && r.busy <= 1, 'Diagnostic event accounting');
  }
  return { meanWithinServiceCommitmentImbalance: commitmentImbalanceAreaMs / result.windowMs,
    meanWithinServiceQueueImbalance: queueImbalanceAreaMs / result.windowMs,
    roomIdleWithCommitmentsMs: rooms.map(r => r.idleWithCommitmentsMs),
    meanAssignmentToCheckinSeconds: result.records.reduce((n, r) => n + r.checked - r.assigned, 0) / result.records.length / 1000,
    drainAfterLastArrivalSeconds: (time - input.scenario.patients[input.scenario.patients.length - 1].arrivalTimeMs) / 1000,
    nominalServiceLoad: input.scenario.steps.map(s => ({ service: s.id, expectedSeconds: s.expectedAverageProcessTimeSeconds,
      rooms: rooms.filter(r => r.service === s.id).length })),
    interpretation: 'Two-room imbalance is time-weighted absolute count difference; more-room extension is twice mean absolute deviation. Idle with commitments is not necessarily avoidable under binding assignments.' };
}

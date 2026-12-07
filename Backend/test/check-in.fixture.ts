import { EventEmitter2 } from '@nestjs/event-emitter';
import { CheckInService } from '../src/modules/check-in/check-in.service';

/** State/rollback model for unit tests only; real locks are tested in MySQL. */
export function checkInFixture() {
  const state = {
    device: { id: 'device-1', roomId: 4, status: 'ACTIVE', type: 'QR_SCANNER', tokenVersion: 0 },
    token: { id: 'token-1', visitAssignmentId: 9, usedAt: null as Date | null, expiresAt: new Date(Date.now() + 60000) },
    assignment: { id: 9, roomId: 4, visitStepId: 12, status: 'WAITING', checkedInAt: null as Date | null, checkInDeadlineAt:null as Date|null },
    step: { id: 12, visitId: 'visit-1', roomTypeId: 1, status: 'ASSIGNED' },
    visit: { id: 'visit-1', status: 'WAITING', patientId:'patient-1', simulationRunId:null },
    room: { id: 4, status: 'ACTIVE', roomTypeId: 1 },
    queue: null as { roomId: number; position: number } | null,
    success: false,
  };
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([]),
    visit: { findUnique: jest.fn(async () => state.visit) },
    patient: {findUnique:jest.fn().mockResolvedValue({simulationRunId:null})},
    lifecyclePolicyConfig:{findUnique:jest.fn().mockResolvedValue({policyEnabled:false})},
    room: { findUnique: jest.fn(async () => state.room) },
    roomQueueEntry: { findUnique: jest.fn(async () => state.queue) },
    checkInLog: { findFirst: jest.fn(async () => state.success ? { success: true } : null) },
    visitAssignment: { updateMany: jest.fn(async ({ data }) => { Object.assign(state.assignment, data); return { count: 1 }; }) },
    visitStep: { updateMany: jest.fn(async ({ data }) => { Object.assign(state.step, data); return { count: 1 }; }) },
  };
  const device = { findById: jest.fn(async () => state.device), update: jest.fn().mockResolvedValue({}) };
  const tokens = {
    findCheckInReference: jest.fn().mockResolvedValue({ id: 'token-1', visitAssignmentId: 9, visitAssignment: { roomId: 4, visitStepId: 12, visitStep: { visitId: 'visit-1' } } }),
    findByToken: jest.fn(async () => state.token),
    consumeUnused: jest.fn(async (_id: string, _assignmentId: number, at: Date) => { state.token.usedAt = at; return true; }),
  };
  const assignments = { findById: jest.fn(async () => state.assignment) };
  const steps = { findById: jest.fn(async () => state.step) };
  const queue = {
    getNextPosition: jest.fn().mockResolvedValue(2),
    create: jest.fn(async ({ position }) => { state.queue = { roomId: 4, position }; return {}; }),
  };
  const logs = { create: jest.fn(async ({ success }) => { if (success) state.success = true; return {}; }) };
  const prisma = { transaction: jest.fn(async (work: (value: typeof tx) => Promise<unknown>) => {
    const before = structuredClone(state);
    try { return await work(tx); } catch (e) { Object.assign(state, before); throw e; }
  }) };
  const events = new EventEmitter2();
  const publish = jest.spyOn(events, 'emitAsync');
  const service = new CheckInService(device as never, tokens as never, assignments as never, steps as never, queue as never, logs as never, prisma as never, events);
  return { service, state, tx, device, tokens, assignments, steps, queue, logs, prisma, events, publish };
}

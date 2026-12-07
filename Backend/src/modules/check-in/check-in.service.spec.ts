import { checkInFixture } from '../../../test/check-in.fixture';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { AssignmentStatus, VisitStepStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { DevicesRepository } from '../devices/devices.repository';
import { VisitAssignmentsRepository } from '../routing/repositories/visit-assignments.repository';
import { VisitTokensRepository } from '../routing/repositories/visit-tokens.repository';
import { VisitStepsRepository } from '../visits/repositories/visit-steps.repository';
import { CheckInService } from './check-in.service';
import { CheckInLogsRepository } from './repositories/check-in-logs.repository';
import { RoomQueueEntriesRepository } from './repositories/room-queue-entries.repository';

describe('CheckInService characterization', () => {
  it('consumes and enqueues atomically', async () => {
    const f = checkInFixture();
    await expect(f.service.checkIn('device-1', { token: 'opaque' }, 0)).resolves.toEqual({visitStepId:12,status:'CHECKED_IN',roomId:4,queuePosition:2});
    expect(f.state.assignment.status).toBe('CHECKED_IN');
    expect(f.state.step.status).toBe('CHECKED_IN');
    expect(f.state.token.usedAt).toEqual(f.state.assignment.checkedInAt);
    expect(f.logs.create).toHaveBeenCalledWith(expect.objectContaining({success:true}),f.tx);
  });

  it('returns a stable sequential retry without another transition', async () => {
    const f = checkInFixture();
    const first = await f.service.checkIn('device-1',{token:'opaque'},0);
    const at = f.state.assignment.checkedInAt;
    expect(await f.service.checkIn('device-1',{token:'opaque'},0)).toEqual(first);
    expect(f.state.assignment.checkedInAt).toEqual(at);
    expect(f.queue.create).toHaveBeenCalledTimes(1);
    expect(f.tokens.consumeUnused).toHaveBeenCalledTimes(1);
    expect(f.logs.create).toHaveBeenCalledTimes(1);
  });

  it('cancels a no-show and atomically removes every source of phantom room load', async () => {
    const tx = {
      $queryRaw:jest.fn().mockResolvedValue([]),
      visitStep: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 12,
            status: VisitStepStatus.ASSIGNED,
            assignments: [
              { id: 9, roomId: 4, status: AssignmentStatus.WAITING },
            ],
          },
          { id: 13, status: VisitStepStatus.READY, assignments: [] },
        ]),
        updateMany: jest.fn().mockResolvedValue({ count: 2 }),
      },
      roomQueueEntry: { deleteMany: jest.fn().mockResolvedValue({ count: 1 }) },
      visitToken: { deleteMany: jest.fn().mockResolvedValue({ count: 1 }) },
      roomRuntime: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
      visitAssignment: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      routingQueue: { deleteMany: jest.fn().mockResolvedValue({ count: 1 }) },
      visit: {findUnique:jest.fn().mockResolvedValue({status:'WAITING'}), update: jest.fn().mockResolvedValue({}) },
    };
    const prisma = {
      visitAssignment:{findMany:jest.fn().mockResolvedValue([{roomId:4}])},
      transaction: jest.fn(async (work: (transaction: typeof tx) => unknown) =>
        work(tx),
      ),
    };
    const eventEmitter = { emitAsync: jest.fn().mockResolvedValue([]) };
    const service = new CheckInService(
      {} as DevicesRepository,
      {} as VisitTokensRepository,
      {} as VisitAssignmentsRepository,
      {} as VisitStepsRepository,
      {} as RoomQueueEntriesRepository,
      {} as CheckInLogsRepository,
      prisma as unknown as PrismaService,
      eventEmitter as unknown as EventEmitter2,
    );

    await expect(service.cancelNoShow('visit-1', 12)).resolves.toBe(true);

    expect(tx.roomQueueEntry.deleteMany).toHaveBeenCalledWith({
      where: { visitAssignmentId: { in: [9] } },
    });
    expect(tx.visitToken.deleteMany).toHaveBeenCalledWith({
      where: { visitAssignmentId: { in: [9] } },
    });
    expect(tx.visitAssignment.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: { in: [9] } },
        data: expect.objectContaining({
          status: AssignmentStatus.CANCELLED,
          cancelReason: 'NO_SHOW_TIMEOUT',
        }),
      }),
    );
    expect(tx.routingQueue.deleteMany).toHaveBeenCalledWith({
      where: { visitStepId: { in: [12, 13] } },
    });
    expect(tx.visit.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'visit-1' },
        data: expect.objectContaining({ status: 'CANCELLED' }),
      }),
    );
  });
});

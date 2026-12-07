import { Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { checkInFixture } from '../../../test/check-in.fixture';
import { CheckInController } from './check-in.controller';
import { CheckInSchema } from './dto/check-in.dto';

describe('Check-in transaction and retry policy', () => {
  const dto = { token: 'opaque' };
  let warn: jest.SpyInstance;
  beforeEach(() => { warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => {}); });
  afterEach(() => warn.mockRestore());

  it('preserves scanner input and forwards the authenticated token version', async () => {
    const f = checkInFixture();
    expect(CheckInSchema.parse(dto)).toEqual(dto);
    expect(CheckInSchema.safeParse({ ...dto, assignmentId: 9 }).success).toBe(false);
    const call = jest.spyOn(f.service, 'checkIn');
    await new CheckInController(f.service).checkIn({ sub: 'device-1', tokenVersion: 0 } as never, dto);
    expect(call).toHaveBeenCalledWith('device-1', dto, 0);
  });

  it('recovers a lost response without duplicate audit, timestamp, consumption or events', async () => {
    const f = checkInFixture();
    await f.service.checkIn('device-1', dto, 0); // discard response
    const committed = structuredClone(f.state);
    await f.service.checkIn('device-1', dto, 0);
    expect(f.state).toEqual(committed);
    expect(f.logs.create).toHaveBeenCalledTimes(1);
    expect(f.tokens.consumeUnused).toHaveBeenCalledTimes(1);
    expect(f.publish).toHaveBeenCalledTimes(2);
  });

  it('returns IN_PROGRESS without reverting state', async () => {
    const f = checkInFixture(); await f.service.checkIn('device-1', dto);
    f.state.assignment.status = f.state.step.status = 'IN_PROGRESS';
    await expect(f.service.checkIn('device-1', dto)).resolves.toMatchObject({status:'IN_PROGRESS',queuePosition:2});
    expect(f.tx.visitAssignment.updateMany).toHaveBeenCalledTimes(1);
  });

  it('rejects COMPLETED without recreating a removed queue', async () => {
    const f = checkInFixture(); await f.service.checkIn('device-1', dto);
    f.state.assignment.status = f.state.step.status = 'COMPLETED'; f.state.queue = null;
    await expect(f.service.checkIn('device-1', dto)).rejects.toMatchObject({status:409});
    expect(f.state.assignment.status).toBe('COMPLETED'); expect(f.state.queue).toBeNull();
  });

  it('does not restore an administratively changed fractional position', async () => {
    const f = checkInFixture(); await f.service.checkIn('device-1', dto);
    f.state.queue!.position = 1.5;
    await expect(f.service.checkIn('device-1', dto)).resolves.toMatchObject({queuePosition:1.5});
    expect(f.queue.create).toHaveBeenCalledTimes(1);
  });

  it('rejects expiry even after successful check-in', async () => {
    const f = checkInFixture(); await f.service.checkIn('device-1', dto);
    f.state.token.expiresAt = new Date(0);
    await expect(f.service.checkIn('device-1', dto)).rejects.toMatchObject({status:409});
    expect(f.queue.create).toHaveBeenCalledTimes(1);
  });

  it.each(['unknown', 'deleted', 'unrelated'])('rejects %s token references', async (kind) => {
    const f = checkInFixture();
    if (kind === 'unknown') f.tokens.findCheckInReference.mockResolvedValueOnce(null);
    else if (kind === 'deleted') f.tokens.findByToken.mockResolvedValueOnce(null as never);
    else f.state.token.visitAssignmentId = 99;
    await expect(f.service.checkIn('device-1', dto)).rejects.toMatchObject({status:404});
    expect(f.queue.create).not.toHaveBeenCalled();
  });

  it.each(['device', 'version', 'room-auth', 'room-status', 'room-type', 'visit', 'step'])('validates current %s after locking', async (kind) => {
    const f = checkInFixture();
    f.tx.$queryRaw.mockImplementationOnce(async () => {
      if (kind === 'device') f.state.device.status = 'INACTIVE';
      if (kind === 'version') f.state.device.tokenVersion = 1;
      if (kind === 'room-auth') f.state.device.roomId = 99;
      if (kind === 'room-status') f.state.room.status = 'INACTIVE';
      if (kind === 'room-type') f.state.room.roomTypeId = 99;
      if (kind === 'visit') f.state.visit.status = 'CANCELLED';
      if (kind === 'step') f.state.step.status = 'CANCELLED';
      return [];
    });
    await expect(f.service.checkIn('device-1', dto, 0)).rejects.toMatchObject({status: ['device','version','room-auth'].includes(kind) ? 403 : 409});
    expect(f.queue.create).not.toHaveBeenCalled();
  });

  it.each(['queue', 'audit', 'timestamp', 'step'])('rejects inconsistent replay missing %s', async (kind) => {
    const f = checkInFixture(); await f.service.checkIn('device-1', dto);
    if (kind === 'queue') f.state.queue = null;
    if (kind === 'audit') f.state.success = false;
    if (kind === 'timestamp') f.state.assignment.checkedInAt = null;
    if (kind === 'step') f.state.step.status = 'ASSIGNED';
    await expect(f.service.checkIn('device-1', dto)).rejects.toMatchObject({status:409});
    expect(f.queue.create).toHaveBeenCalledTimes(1);
  });

  it('does not transition when conditional consumption fails', async () => {
    const f = checkInFixture(); f.tokens.consumeUnused.mockResolvedValueOnce(false);
    await expect(f.service.checkIn('device-1', dto)).rejects.toMatchObject({status:409});
    expect(f.state.token.usedAt).toBeNull(); expect(f.state.assignment.status).toBe('WAITING');
    expect(f.queue.create).not.toHaveBeenCalled();
  });

  it('rolls back token and statuses if queue creation fails', async () => {
    const f = checkInFixture(); f.queue.create.mockRejectedValueOnce(new Error('write failed'));
    await expect(f.service.checkIn('device-1', dto)).rejects.toThrow('write failed');
    expect(f.state.token.usedAt).toBeNull(); expect(f.state.assignment.status).toBe('WAITING');
    expect(f.state.step.status).toBe('ASSIGNED'); expect(f.state.success).toBe(false);
  });

  it.each(['sync', 'async'])('isolates %s event failures and still attempts the other event', async (kind) => {
    const f = checkInFixture();
    if (kind === 'sync') f.publish.mockImplementationOnce(() => { throw new Error('listener'); });
    else f.publish.mockRejectedValueOnce(new Error('listener'));
    await expect(f.service.checkIn('device-1', dto)).resolves.toMatchObject({status:'CHECKED_IN'});
    expect(f.state.success).toBe(true); expect(f.publish).toHaveBeenCalledTimes(2); expect(warn).toHaveBeenCalled();
  });

  it.each(['P2034', 'P2002', 'P2010'])('retries bounded database contention %s', async (code) => {
    const f = checkInFixture();
    f.prisma.transaction.mockRejectedValueOnce(new Prisma.PrismaClientKnownRequestError('conflict', {code,clientVersion:'5.22',meta:{code:'1213', target:'room_queue_entries_room_id_position_key', modelName:'RoomQueueEntry'}}));
    await expect(f.service.checkIn('device-1', dto)).resolves.toMatchObject({status:'CHECKED_IN'});
    expect(f.prisma.transaction).toHaveBeenCalledTimes(2); expect(f.queue.create).toHaveBeenCalledTimes(1);
  });

  it('returns retryable 503 when all three attempts conflict', async () => {
    const f = checkInFixture();
    f.prisma.transaction.mockRejectedValue(new Prisma.PrismaClientKnownRequestError('conflict', {code:'P2034',clientVersion:'5.22'}));
    await expect(f.service.checkIn('device-1', dto)).rejects.toMatchObject({status:503});
    expect(f.prisma.transaction).toHaveBeenCalledTimes(3); expect(f.queue.create).not.toHaveBeenCalled();
  });
});

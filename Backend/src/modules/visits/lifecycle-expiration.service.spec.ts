import { LifecycleExpirationService } from './lifecycle-expiration.service';
import { EventEmitter2 } from '@nestjs/event-emitter';
const now = new Date('2026-12-01T00:00:00Z');
function fixture() {
    let a: any = { id: 1, roomId: 2, visitStepId: 3, status: 'WAITING', checkInDeadlineAt: now, checkedInAt: null, startedAt: null, completedAt: null, qrToken: { id: 'qr', usedAt: null }, queueEntry: null, roomRuntime: null, visitStep: { id: 3, visitId: 'visit', status: 'ASSIGNED', visit: { id: 'visit', status: 'WAITING', lifecycleVersion: 0, simulationRunId: null, patient: { simulationRunId: null } } } };
    const tx: any = { $queryRaw: jest.fn().mockResolvedValue([{ now }]), lifecyclePolicyConfig: { findUnique: jest.fn().mockResolvedValue({ policyEnabled: true, expirationSchedulerEnabled: true }) }, visitAssignment: { findUnique: jest.fn(async () => structuredClone(a)), count: jest.fn().mockResolvedValue(1), updateMany: jest.fn(async ({ data }: any) => { Object.assign(a, data); return { count: 1 }; }) }, visitStep: { findMany: jest.fn().mockResolvedValue([{ id: 3, status: 'ASSIGNED', routingQueue: null, dependencies: [], assignments: [] }]), update: jest.fn(async () => { a.visitStep.status = 'READY'; }) }, visitToken: { deleteMany: jest.fn(async () => { a.qrToken = null; }) }, routingQueue: { deleteMany: jest.fn() }, visit: { update: jest.fn(async () => { a.visitStep.visit.status = 'SUSPENDED'; }) } };
    const prisma: any = { visitAssignment: { findUnique: jest.fn(async () => structuredClone(a)) }, transaction: jest.fn(async (work: any) => { const before = structuredClone(a); try {
            return await work(tx);
        }
        catch (e) {
            a = before;
            throw e;
        } }) };
    const audit: any = { log: jest.fn() };
    const events = new EventEmitter2();
    const publish = jest.spyOn(events, 'emitAsync');
    return { service: new LifecycleExpirationService(prisma, audit, events), tx, audit, publish, get a() { return a; } };
}
describe('atomic production expiration', () => {
    it('expires at equality, suspends once, deletes QR and preserves history', async () => {
        const f = fixture();
        expect(await f.service.expire(1)).toBe(true);
        expect(f.a.status).toBe('EXPIRED');
        expect(f.a.visitStep.visit.status).toBe('SUSPENDED');
        expect(f.a.qrToken).toBeNull();
        expect(await f.service.expire(1)).toBe(false);
        expect(f.audit.log).toHaveBeenCalledTimes(1);
    });
    it('does not expire before deadline or with flags off', async () => {
        const f = fixture();
        f.a.checkInDeadlineAt = new Date(now.getTime() + 1);
        expect(await f.service.expire(1)).toBe(false);
        f.a.checkInDeadlineAt = now;
        f.tx.lifecyclePolicyConfig.findUnique.mockResolvedValue({ policyEnabled: false, expirationSchedulerEnabled: true });
        expect(await f.service.expire(1)).toBe(false);
    });
    it.each(['visit', 'patient'])('excludes synthetic %s markers in direct calls', async (marker) => {
        const f = fixture();
        if (marker === 'visit')
            f.a.visitStep.visit.simulationRunId = 'run';
        else
            f.a.visitStep.visit.patient.simulationRunId = 'run';
        expect(await f.service.expire(1)).toBe(false);
    });
    it('rejects physical claims and invalid routing work without deleting them', async () => {
        const f = fixture();
        f.a.queueEntry = {};
        await expect(f.service.expire(1)).rejects.toMatchObject({ status: 409 });
        expect(f.tx.visitToken.deleteMany).not.toHaveBeenCalled();
        f.a.queueEntry = null;
        f.tx.visitStep.findMany.mockResolvedValue([{ id: 3, status: 'ASSIGNED', routingQueue: {}, dependencies: [], assignments: [] }]);
        await expect(f.service.expire(1)).rejects.toMatchObject({ status: 409 });
    });
    it('rolls back all expiration changes when durable audit fails', async () => {
        const f = fixture();
        f.audit.log.mockRejectedValue(new Error('audit unavailable'));
        await expect(f.service.expire(1)).rejects.toThrow('audit unavailable');
        expect(f.a.status).toBe('WAITING');
        expect(f.a.qrToken).not.toBeNull();
        expect(f.publish).not.toHaveBeenCalled();
    });
});

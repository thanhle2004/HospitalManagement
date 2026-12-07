import { LifecycleExpirationScheduler } from './lifecycle-expiration.scheduler';
function fixture() {
    const tx: any = { $queryRaw: jest.fn().mockResolvedValue([{ now: new Date('2026-12-01T00:00:00Z') }]) };
    const prisma: any = { lifecyclePolicyConfig: { findUnique: jest.fn().mockResolvedValue({ policyEnabled: false, expirationSchedulerEnabled: false }) }, transaction: jest.fn(async (work: any) => work(tx)), visitAssignment: { findMany: jest.fn().mockResolvedValue([]) } };
    const expiration: any = { expire: jest.fn().mockResolvedValue(true) };
    return { prisma, expiration, worker: new LifecycleExpirationScheduler(prisma, expiration) };
}
describe('default-off expiration worker', () => {
    it.each([null, { policyEnabled: false, expirationSchedulerEnabled: true }, { policyEnabled: true, expirationSchedulerEnabled: false }])('does no discovery when disabled (%j)', async (config) => {
        const f = fixture();
        f.prisma.lifecyclePolicyConfig.findUnique.mockResolvedValue(config);
        await f.worker.tick();
        expect(f.prisma.transaction).not.toHaveBeenCalled();
        expect(f.expiration.expire).not.toHaveBeenCalled();
    });
    it('bounds discovery and excludes either synthetic marker', async () => {
        const f = fixture();
        f.prisma.lifecyclePolicyConfig.findUnique.mockResolvedValue({ policyEnabled: true, expirationSchedulerEnabled: true });
        await f.worker.tick();
        expect(f.prisma.visitAssignment.findMany).toHaveBeenCalledWith(expect.objectContaining({ take: 100, where: expect.objectContaining({ status: 'WAITING', visitStep: { visit: { status: { in: ['WAITING', 'IN_PROGRESS'] }, simulationRunId: null, patient: { simulationRunId: null } } } }) }));
    });
    it('isolates candidate failure, cools it down, and still processes siblings', async () => {
        const f = fixture();
        f.prisma.lifecyclePolicyConfig.findUnique.mockResolvedValue({ policyEnabled: true, expirationSchedulerEnabled: true });
        f.prisma.visitAssignment.findMany.mockResolvedValue([{ id: 1, checkInDeadlineAt: new Date(0) }, { id: 2, checkInDeadlineAt: new Date(0) }]);
        f.expiration.expire.mockRejectedValueOnce(new Error('poison row'));
        await f.worker.tick();
        await f.worker.tick();
        expect(f.expiration.expire.mock.calls.map((c: any) => c[0])).toEqual([1, 2, 2]);
    });
    it('uses keyset continuation after a full batch and wraps after an empty page', async () => {
        const f = fixture();
        f.prisma.lifecyclePolicyConfig.findUnique.mockResolvedValue({ policyEnabled: true, expirationSchedulerEnabled: true });
        f.prisma.visitAssignment.findMany.mockResolvedValueOnce(Array.from({ length: 100 }, (_, id) => ({ id: id + 1, checkInDeadlineAt: new Date(0) }))).mockResolvedValue([]);
        await f.worker.tick();
        await f.worker.tick();
        await f.worker.tick();
        expect(f.prisma.visitAssignment.findMany.mock.calls[1][0].where.OR).toBeDefined();
        expect(f.prisma.visitAssignment.findMany.mock.calls[2][0].where.OR).toBeUndefined();
    });
});

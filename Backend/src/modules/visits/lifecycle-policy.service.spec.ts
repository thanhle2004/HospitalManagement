import { LifecyclePolicyService } from './lifecycle-policy.service';
const now = new Date('2026-12-01T00:00:00Z');
const actor = { sub: 'admin', exp: now.getTime() / 1000 + 100, tokenVersion: 0 };
function fixture() {
    let row: any = { version: 0, checkInDeadlineSeconds: 600, updatedAt: now, policyEnabled: false, expirationSchedulerEnabled: false };
    let receipt: any = null;
    const tx: any = { $queryRaw: jest.fn().mockResolvedValue([{ now }]), user: { findUnique: jest.fn().mockResolvedValue({ status: 'ACTIVE', tokenVersion: 0, roleAssignments: [{ role: { code: 'ADMIN', permissions: ['lifecycle.config.manage', 'lifecycle.config.read'].map(code => ({ permission: { code } })) } }] }) }, lifecyclePolicyConfig: { findUnique: jest.fn(async () => structuredClone(row)), update: jest.fn(async ({ data }: any) => { row = { ...row, ...data, version: row.version + 1 }; return row; }) }, activityLog: { findFirst: jest.fn(async () => receipt) } };
    const prisma: any = { transaction: jest.fn(async (work: any) => { const before = structuredClone(row); try {
            return await work(tx);
        }
        catch (e) {
            row = before;
            throw e;
        } }) };
    const audit: any = { log: jest.fn(async (p: any) => { receipt = p; }) };
    const config: any = { get: () => 1800 };
    return { service: new LifecyclePolicyService(prisma, audit, config), tx, audit, config, get row() { return row; } };
}
describe('persisted lifecycle policy', () => {
    it('updates duration once, audits it, and never activates flags', async () => {
        const f = fixture();
        const input = { checkInDeadlineSeconds: 120, expectedVersion: 0, reason: 'Arrival policy' };
        expect((await f.service.update(actor, input)).version).toBe(1);
        expect((await f.service.update(actor, input)).version).toBe(1);
        expect(f.audit.log).toHaveBeenCalledTimes(1);
        expect(f.row.policyEnabled).toBe(false);
        expect(f.row.expirationSchedulerEnabled).toBe(false);
    });
    it.each([59, 1801, 60.5])('rejects duration outside approved integer range (%s)', async (seconds) => {
        const f = fixture();
        await expect(f.service.update(actor, { checkInDeadlineSeconds: seconds, expectedVersion: 0, reason: 'Requested' })).rejects.toMatchObject({ status: 400 });
    });
    it('rejects duration beyond QR security TTL', async () => {
        const f = fixture();
        f.config.get = () => 300;
        await expect(f.service.update(actor, { checkInDeadlineSeconds: 600, expectedVersion: 0, reason: 'Requested' })).rejects.toMatchObject({ status: 400 });
        expect(f.tx.lifecyclePolicyConfig.update).not.toHaveBeenCalled();
    });
    it('rejects revoked identity and stale configuration version', async () => {
        const f = fixture();
        await expect(f.service.update({ ...actor, tokenVersion: 1 }, { checkInDeadlineSeconds: 120, expectedVersion: 0, reason: 'Requested' })).rejects.toMatchObject({ status: 401 });
        await expect(f.service.update(actor, { checkInDeadlineSeconds: 120, expectedVersion: 99, reason: 'Requested' })).rejects.toMatchObject({ response: { code: 'CONFIG_VERSION_CONFLICT' } });
    });
    it('rolls back duration when audit storage fails', async () => {
        const f = fixture();
        f.audit.log.mockRejectedValue(new Error('audit offline'));
        await expect(f.service.update(actor, { checkInDeadlineSeconds: 120, expectedVersion: 0, reason: 'Requested' })).rejects.toThrow('audit offline');
        expect(f.row.version).toBe(0);
        expect(f.row.checkInDeadlineSeconds).toBe(600);
    });
});

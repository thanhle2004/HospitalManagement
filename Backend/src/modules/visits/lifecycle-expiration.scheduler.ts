import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../../prisma/prisma.service';
import { lifecycleNow } from '../../prisma/lifecycle-clock';
import { LifecycleExpirationService } from './lifecycle-expiration.service';
@Injectable()
export class LifecycleExpirationScheduler {
    private running = false;
    private readonly failures = new Map<number, number>();
    private cursor: {
        checkInDeadlineAt: Date;
        id: number;
    } | null = null;
    private readonly logger = new Logger(LifecycleExpirationScheduler.name);
    constructor(private readonly prisma: PrismaService, private readonly expiration: LifecycleExpirationService) { }
    @Cron('*/15 * * * * *')
    async tick() {
        if (this.running)
            return;
        this.running = true;
        try {
            const policy = await this.prisma.lifecyclePolicyConfig.findUnique({ where: { id: 1 } });
            if (!policy?.policyEnabled || !policy.expirationSchedulerEnabled)
                return;
            const now = await this.prisma.transaction(tx => lifecycleNow(tx));
            const rows = await this.prisma.visitAssignment.findMany({ where: { status: 'WAITING', checkInDeadlineAt: { not: null, lte: now }, visitStep: { visit: { status: { in: ['WAITING', 'IN_PROGRESS'] }, simulationRunId: null, patient: { simulationRunId: null } } }, ...(this.cursor ? { OR: [{ checkInDeadlineAt: { gt: this.cursor.checkInDeadlineAt } }, { checkInDeadlineAt: this.cursor.checkInDeadlineAt, id: { gt: this.cursor.id } }] } : {}) }, orderBy: [{ checkInDeadlineAt: 'asc' }, { id: 'asc' }], take: 100, select: { id: true, checkInDeadlineAt: true } });
            this.cursor = rows.length === 100 ? { id: rows[rows.length - 1].id, checkInDeadlineAt: rows[rows.length - 1].checkInDeadlineAt! } : null;
            for (const [id, until] of this.failures)
                if (until <= now.getTime())
                    this.failures.delete(id);
            let index = 0;
            await Promise.all(Array.from({ length: Math.min(4, rows.length) }, async () => {
                while (index < rows.length) {
                    const row = rows[index++];
                    if ((this.failures.get(row.id) ?? 0) > now.getTime())
                        continue;
                    try {
                        await this.expiration.expire(row.id);
                        this.failures.delete(row.id);
                    }
                    catch {
                        if (this.failures.size < 1000)
                            this.failures.set(row.id, now.getTime() + 60000);
                        this.logger.warn('Lifecycle expiration candidate failed; retained for a later sweep');
                    }
                }
            }));
        }
        catch {
            this.logger.error('Lifecycle expiration sweep failed');
        }
        finally {
            this.running = false;
        }
    }
}

import { ConfigService } from '@nestjs/config';
import { HttpException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { lifecycleNow } from '../../prisma/lifecycle-clock';
import { lockLifecycle, retryLifecycle } from '../../prisma/lifecycle-locks';
import { ActivityLogService } from '../activity-log/activity-log.service';
export interface LifecycleStaffIdentity {
    sub: string;
    tokenVersion?: number;
    exp?: number;
}
export function lifecycleError(status: number, code: string): never {
    throw new HttpException({ message: code, code }, status);
}
/** Current authorization is sampled inside the command transaction. */
export async function authorizeLifecycleStaff(tx: Prisma.TransactionClient, actor: LifecycleStaffIdentity, permission: string, now: Date, requiredRole?: string) {
    if (!actor.exp || actor.exp * 1000 <= now.getTime())
        lifecycleError(401, 'AUTHENTICATION_REQUIRED');
    const user = await tx.user.findUnique({ where: { id: actor.sub }, include: { roleAssignments: { include: { role: { include: { permissions: { include: { permission: true } } } } } } } });
    if (!user || user.deletedAt || user.status !== 'ACTIVE' || user.tokenVersion !== (actor.tokenVersion ?? 0))
        lifecycleError(401, 'AUTHENTICATION_REQUIRED');
    const roles = user.roleAssignments.map(link => link.role.code);
    const permissions = user.roleAssignments.flatMap(link => link.role.permissions.map(p => p.permission.code));
    if ((requiredRole && !roles.includes(requiredRole)) || !permissions.includes(permission))
        lifecycleError(403, 'PERMISSION_DENIED');
}
@Injectable()
export class LifecyclePolicyService {
    constructor(private readonly prisma: PrismaService, private readonly audit: ActivityLogService, private readonly config: ConfigService) { }
    async read(actor: LifecycleStaffIdentity) {
        return this.prisma.transaction(async (tx) => {
            const now = await lifecycleNow(tx);
            await authorizeLifecycleStaff(tx, actor, 'lifecycle.config.read', now, 'ADMIN');
            const config = await tx.lifecyclePolicyConfig.findUnique({ where: { id: 1 } });
            if (!config || !Number.isInteger(config.checkInDeadlineSeconds) || config.checkInDeadlineSeconds < 60 || config.checkInDeadlineSeconds > 1800)
                lifecycleError(503, 'POLICY_NOT_READY');
            return { checkInDeadlineSeconds: config.checkInDeadlineSeconds, version: config.version, updatedAt: config.updatedAt };
        }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
    }
    async update(actor: LifecycleStaffIdentity, input: {
        checkInDeadlineSeconds: number;
        expectedVersion: number;
        reason: string;
    }, requestId?: string) {
        if (!Number.isInteger(input.checkInDeadlineSeconds) || input.checkInDeadlineSeconds < 60 || input.checkInDeadlineSeconds > 1800 || !Number.isInteger(input.expectedVersion) || input.expectedVersion < 0 || typeof input.reason !== 'string' || !input.reason.trim() || input.reason.length > 500)
            lifecycleError(400, 'INVALID_REQUEST');
        const securityTtl = this.config.get<number>('routing.qrExpiresInSeconds');
        if (!Number.isFinite(securityTtl) || securityTtl! < input.checkInDeadlineSeconds)
            lifecycleError(400, 'INVALID_REQUEST');
        return retryLifecycle(() => this.prisma.transaction(async (tx) => {
            await lockLifecycle(tx, { users: [actor.sub] });
            await tx.$queryRaw `SELECT id FROM lifecycle_policy_config WHERE id=1 FOR UPDATE`;
            const now = await lifecycleNow(tx);
            await authorizeLifecycleStaff(tx, actor, 'lifecycle.config.manage', now, 'ADMIN');
            const prior = await tx.lifecyclePolicyConfig.findUnique({ where: { id: 1 } });
            if (!prior)
                lifecycleError(503, 'POLICY_NOT_READY');
            if (prior.version === input.expectedVersion + 1 && prior.checkInDeadlineSeconds === input.checkInDeadlineSeconds && await tx.activityLog.findFirst({ where: { entity: 'LifecyclePolicyConfig', entityId: '1', action: 'LIFECYCLE_CONFIG_UPDATED', AND: [{ metadata: { path: '$.priorVersion', equals: input.expectedVersion } }, { metadata: { path: '$.newVersion', equals: prior.version } }] } }))
                return { checkInDeadlineSeconds: prior.checkInDeadlineSeconds, version: prior.version, updatedAt: prior.updatedAt };
            if (prior.version !== input.expectedVersion)
                lifecycleError(409, 'CONFIG_VERSION_CONFLICT');
            const config = await tx.lifecyclePolicyConfig.update({ where: { id: 1 }, data: { checkInDeadlineSeconds: input.checkInDeadlineSeconds, version: { increment: 1 }, updatedAt: now } });
            await this.audit.log({ userId: actor.sub, action: 'LIFECYCLE_CONFIG_UPDATED', entity: 'LifecyclePolicyConfig', entityId: '1', metadata: { actorType: 'STAFF', actorId: actor.sub, previousSeconds: prior.checkInDeadlineSeconds, newSeconds: config.checkInDeadlineSeconds, priorVersion: prior.version, newVersion: config.version, operationAt: now.toISOString(), reason: input.reason, requestId } }, tx);
            return { checkInDeadlineSeconds: config.checkInDeadlineSeconds, version: config.version, updatedAt: config.updatedAt };
        }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted }), () => new HttpException({ message: 'LIFECYCLE_BUSY', code: 'LIFECYCLE_BUSY' }, 503));
    }
}

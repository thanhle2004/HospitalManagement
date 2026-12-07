import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { PrismaService } from '../../prisma/prisma.service';
import { lifecycleNow } from '../../prisma/lifecycle-clock';
import { lockLifecycle, retryLifecycle, notifyLifecycle, LifecycleContention } from '../../prisma/lifecycle-locks';
import { ActivityLogService } from '../activity-log/activity-log.service';
import { authorizeLifecycleStaff, LifecycleStaffIdentity, lifecycleError } from './lifecycle-policy.service';
import { VISIT_UPDATED_EVENT, VisitUpdatedEvent } from './events/visit-updated.event';
import { VISIT_STEP_READY_EVENT, VisitStepReadyEvent } from './events/visit-step-ready.event';
import { ROOM_QUEUE_UPDATED_EVENT, RoomQueueUpdatedEvent } from '../check-in/events/room-queue-updated.event';
export type LifecycleActor = LifecycleStaffIdentity & {
    kind: 'PATIENT' | 'STAFF';
};
export interface LifecycleCommand {
    expectedLifecycleVersion: number;
    reasonCode?: string;
    reason?: string;
}
const active = ['WAITING', 'CHECKED_IN', 'IN_PROGRESS'] as const;
@Injectable()
export class VisitLifecycleService {
    constructor(private readonly prisma: PrismaService, private readonly audit: ActivityLogService, private readonly events: EventEmitter2) { }
    private async graph(tx: Prisma.TransactionClient, id: string) {
        return tx.visit.findUnique({ where: { id }, include: { patient: true, steps: { include: { dependencies: true, routingQueue: true, assignments: { include: { qrToken: true, queueEntry: true, roomRuntime: true, room: true } } } } } });
    }
    private async authorize(tx: Prisma.TransactionClient, actor: LifecycleActor, id: string, permission: string, now: Date, role?: string) {
        if (actor.kind === 'STAFF')
            await authorizeLifecycleStaff(tx, actor, permission, now, role);
        const v = await this.graph(tx, id);
        if (actor.kind === 'PATIENT') {
            if (!actor.exp || actor.exp * 1000 <= now.getTime())
                lifecycleError(401, 'AUTHENTICATION_REQUIRED');
            const patient = await tx.patient.findUnique({ where: { id: actor.sub } });
            if (!patient || patient.tokenVersion !== (actor.tokenVersion ?? 0))
                lifecycleError(401, 'AUTHENTICATION_REQUIRED');
            if (!v || v.patientId !== actor.sub)
                lifecycleError(404, 'VISIT_NOT_FOUND');
        }
        if (!v)
            lifecycleError(404, 'VISIT_NOT_FOUND');
        if (v.simulationRunId !== null || v.patient.simulationRunId !== null)
            lifecycleError(403, 'PERMISSION_DENIED');
        return v;
    }
    private async historyVerified(tx: Prisma.TransactionClient, id: string) {
        return !!await tx.activityLog.findFirst({ where: { entity: 'Visit', entityId: id, action: 'VISIT_LIFECYCLE_CREATED' } });
    }
    private async replay(tx: Prisma.TransactionClient, id: string, action: string | string[], version: number) {
        return !!await tx.activityLog.findFirst({ where: { entity: 'Visit', entityId: id, action: { in: typeof action === 'string' ? [action] : action }, AND: [{ metadata: { path: '$.priorLifecycleVersion', equals: version } }, { metadata: { path: '$.newLifecycleVersion', equals: version + 1 } }] } });
    }
    private historyStarted(v: NonNullable<Awaited<ReturnType<VisitLifecycleService['graph']>>>) {
        return v.steps.some(s => s.completedAt || ['IN_PROGRESS', 'COMPLETED'].includes(s.status) || s.assignments.some(a => a.startedAt || a.completedAt || ['IN_PROGRESS', 'COMPLETED'].includes(a.status)));
    }
    async read(id: string, actor: LifecycleActor) {
        return this.prisma.transaction(async (tx) => {
            await lockLifecycle(tx, { visits: [id], users: actor.kind === 'STAFF' ? [actor.sub] : [] });
            const now = await lifecycleNow(tx);
            const v = await this.authorize(tx, actor, id, 'visits.lifecycle.read.hospital', now);
            return this.view(tx, v, actor, now);
        }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
    }
    private async view(tx: Prisma.TransactionClient, v: NonNullable<Awaited<ReturnType<VisitLifecycleService['graph']>>>, actor: LifecycleActor, now: Date) {
        const assignments = v.steps.flatMap(s => s.assignments).sort((a, b) => b.assignedAt.getTime() - a.assignedAt.getTime() || b.id - a.id);
        const current = assignments.find(a => active.includes(a.status as typeof active[number]));
        const expired = assignments.find(a => a.status === 'EXPIRED');
        const terminal = ['CANCELLED', 'COMPLETED'].includes(v.status);
        const running = v.steps.some(s => s.status === 'IN_PROGRESS' || s.assignments.some(a => a.status === 'IN_PROGRESS'));
        const policy = await tx.lifecyclePolicyConfig.findUnique({ where: { id: 1 } });
        const ready = v.steps.some(s => s.status === 'READY');
        let canResume = !!policy?.policyEnabled && v.status === 'SUSPENDED' && !current && ready;
        let canCancel = !!policy?.policyEnabled && !terminal && !running;
        if (actor.kind === 'PATIENT')
            canCancel = canCancel && !this.historyStarted(v) && await this.historyVerified(tx, v.id);
        else {
            try {
                await authorizeLifecycleStaff(tx, actor, 'visits.resume.hospital', now, 'NURSE');
            }
            catch {
                canResume = false;
            }
            try {
                await authorizeLifecycleStaff(tx, actor, 'visits.cancel.hospital', now);
            }
            catch {
                canCancel = false;
            }
        }
        return { visitId: v.id, status: v.status, lifecycleVersion: v.lifecycleVersion, serverTime: now, suspendedAt: v.suspendedAt, suspensionReason: v.status === 'SUSPENDED' ? 'DEADLINE_MISSED' : null, canResume, canCancel, ineligibilityCode: canResume || canCancel ? null : 'LIFECYCLE_INELIGIBLE', routing: { state: terminal ? 'TERMINAL' : v.status === 'SUSPENDED' ? 'BLOCKED_SUSPENDED' : current ? 'ASSIGNED' : ready ? 'PENDING' : 'NO_READY_STEP' }, currentAssignment: current ? { id: current.id, visitStepId: current.visitStepId, status: current.status, assignedAt: current.assignedAt, checkInDeadlineAt: current.checkInDeadlineAt, deadlineElapsed: !!current.checkInDeadlineAt && now >= current.checkInDeadlineAt, room: { id: current.room.id, roomNumber: current.room.roomNumber, name: current.room.name }, qrAvailable: current.status === 'WAITING' && !!current.qrToken && !current.qrToken.usedAt && now <= current.qrToken.expiresAt && (!current.checkInDeadlineAt || now < current.checkInDeadlineAt), qrExpiresAt: current.qrToken?.expiresAt ?? null } : null, latestExpiredAssignment: expired ? { id: expired.id, status: expired.status, expiredAt: expired.expiredAt } : null };
    }
    async command(id: string, actor: LifecycleActor, input: LifecycleCommand, operation: 'resume' | 'cancel') {
        if (!Number.isInteger(input.expectedLifecycleVersion) || input.expectedLifecycleVersion < 0)
            lifecycleError(400, 'INVALID_REQUEST');
        if (operation === 'resume' && actor.kind === 'STAFF' && input.reason !== 'PATIENT_REQUEST')
            lifecycleError(400, 'INVALID_REQUEST');
        if (operation === 'cancel' && (actor.kind === 'PATIENT' ? input.reasonCode !== 'PATIENT_LEFT' : !['PATIENT_REQUEST', 'PATIENT_LEFT', 'ADMINISTRATIVE'].includes(input.reasonCode ?? '') || !input.reason?.trim() || input.reason.length > 500))
            lifecycleError(400, 'INVALID_REQUEST');
        const result = await retryLifecycle(async () => {
            const hints = operation === 'cancel' ? await this.prisma.visitAssignment.findMany({ where: { visitStep: { visitId: id } }, select: { roomId: true } }) : [];
            const rooms = [...new Set(hints.map(a => a.roomId))];
            return this.prisma.transaction(async (tx) => {
                await lockLifecycle(tx, { visits: [id], rooms, users: actor.kind === 'STAFF' ? [actor.sub] : [], runtimes: rooms });
                let now = await lifecycleNow(tx);
                const v = await this.authorize(tx, actor, id, operation === 'resume' ? 'visits.resume.hospital' : 'visits.cancel.hospital', now, operation === 'resume' ? 'NURSE' : undefined);
                const policy = await tx.lifecyclePolicyConfig.findUnique({ where: { id: 1 } });
                if (!policy?.policyEnabled)
                    lifecycleError(503, 'POLICY_NOT_READY');
                const assignments = v.steps.flatMap(s => s.assignments);
                if (operation === 'cancel' && assignments.some(a => !rooms.includes(a.roomId)))
                    throw new LifecycleContention('Visit room graph changed');
                await lockLifecycle(tx, { steps: v.steps.map(s => s.id), assignments: assignments.map(a => a.id), tokens: assignments.flatMap(a => a.qrToken ? [a.qrToken.id] : []), queueAssignments: assignments.map(a => a.id) });
                now = await lifecycleNow(tx);
                await this.authorize(tx, actor, id, operation === 'resume' ? 'visits.resume.hospital' : 'visits.cancel.hospital', now, operation === 'resume' ? 'NURSE' : undefined);
                const action = operation === 'resume' ? 'VISIT_RESUMED' : actor.kind === 'PATIENT' ? 'VISIT_CANCELLED_BY_PATIENT' : 'VISIT_CANCELLED_BY_STAFF';
                if (operation === 'cancel' && actor.kind === 'PATIENT') {
                    if (this.historyStarted(v))
                        lifecycleError(409, 'EXAM_ALREADY_STARTED');
                    if (!await this.historyVerified(tx, id))
                        lifecycleError(409, 'CLINICAL_HISTORY_UNVERIFIED');
                }
                if (v.lifecycleVersion === input.expectedLifecycleVersion + 1 && (operation === 'resume' ? ['WAITING', 'IN_PROGRESS'].includes(v.status) : v.status === 'CANCELLED') && await this.replay(tx, id, operation === 'cancel' ? ['VISIT_CANCELLED_BY_PATIENT', 'VISIT_CANCELLED_BY_STAFF'] : action, input.expectedLifecycleVersion))
                    return { applied: false, ready: [] as number[], rooms: [] as number[], lifecycle: await this.view(tx, v, actor, now) };
                if (v.lifecycleVersion !== input.expectedLifecycleVersion)
                    lifecycleError(409, 'STALE_LIFECYCLE_VERSION');
                if (['COMPLETED', 'CANCELLED'].includes(v.status))
                    lifecycleError(409, 'VISIT_TERMINAL');
                const ready = v.steps.filter(s => s.status === 'READY');
                if (operation === 'resume') {
                    if (v.status !== 'SUSPENDED')
                        lifecycleError(409, 'VISIT_NOT_SUSPENDED');
                    if (assignments.some(a => active.includes(a.status as typeof active[number]) || a.queueEntry || a.roomRuntime || (a.qrToken && (a.status === 'EXPIRED' || !a.qrToken.usedAt))) || v.steps.some(s => s.routingQueue || ['ASSIGNED', 'CHECKED_IN', 'IN_PROGRESS'].includes(s.status)) || !ready.length)
                        lifecycleError(409, 'LIFECYCLE_INTEGRITY_CONFLICT');
                    for (const step of ready) {
                        if (step.dependencies.some(d => !v.steps.some(s => s.id === d.requiredStepId && ['COMPLETED', 'SKIPPED'].includes(s.status))))
                            lifecycleError(409, 'LIFECYCLE_INTEGRITY_CONFLICT');
                        await tx.routingQueue.upsert({ where: { visitStepId: step.id }, create: { visitStepId: step.id }, update: {} });
                    }
                }
                else {
                    if (v.steps.some(s => s.status === 'IN_PROGRESS') || assignments.some(a => a.status === 'IN_PROGRESS'))
                        lifecycleError(409, 'EXAM_IN_PROGRESS');
                    if (assignments.some(a => a.roomRuntime))
                        lifecycleError(409, 'LIFECYCLE_INTEGRITY_CONFLICT');
                    const affected = assignments.filter(a => ['WAITING', 'CHECKED_IN'].includes(a.status));
                    if (affected.length > 1 || v.steps.some(step => {
                        const allocated = step.assignments.filter(a => ['WAITING', 'CHECKED_IN'].includes(a.status));
                        if (['ASSIGNED', 'CHECKED_IN'].includes(step.status) && allocated.length !== 1)
                            return true;
                        return allocated.some(a => a.startedAt || a.completedAt || a.roomId !== a.queueEntry?.roomId && !!a.queueEntry || (a.status === 'WAITING' ? (step.status !== 'ASSIGNED' || !!a.checkedInAt || !!a.qrToken?.usedAt || !!a.queueEntry) : (step.status !== 'CHECKED_IN' || !a.checkedInAt || !a.queueEntry)));
                    }))
                        lifecycleError(409, 'LIFECYCLE_INTEGRITY_CONFLICT');
                    if (assignments.some(a => a.queueEntry && !affected.includes(a)))
                        lifecycleError(409, 'LIFECYCLE_INTEGRITY_CONFLICT');
                    await tx.roomQueueEntry.deleteMany({ where: { visitAssignmentId: { in: affected.map(a => a.id) } } });
                    await tx.visitToken.deleteMany({ where: { visitAssignment: { visitStep: { visitId: id } } } });
                    await tx.visitAssignment.updateMany({ where: { id: { in: affected.map(a => a.id) } }, data: { status: 'CANCELLED', cancelledAt: now, cancelReason: actor.kind === 'PATIENT' ? 'PATIENT_LEFT' : 'ADMIN_INTERVENTION' } });
                    await tx.visitStep.updateMany({ where: { visitId: id, status: { notIn: ['COMPLETED', 'SKIPPED', 'CANCELLED'] } }, data: { status: 'CANCELLED' } });
                    await tx.routingQueue.deleteMany({ where: { visitStep: { visitId: id } } });
                }
                await tx.visit.update({ where: { id }, data: { status: operation === 'resume' ? 'WAITING' : 'CANCELLED', suspendedAt: null, ...(operation === 'cancel' ? { cancelledAt: now } : {}), lifecycleVersion: { increment: 1 } } });
                await this.audit.log({ userId: actor.kind === 'STAFF' ? actor.sub : undefined, action, entity: 'Visit', entityId: id, metadata: { actorType: actor.kind, actorId: actor.sub, previousState: v.status, newState: operation === 'resume' ? 'WAITING' : 'CANCELLED', priorLifecycleVersion: v.lifecycleVersion, newLifecycleVersion: v.lifecycleVersion + 1, operationAt: now.toISOString(), reason: input.reason ?? input.reasonCode ?? 'PATIENT_REQUEST', reasonCode: input.reasonCode } }, tx);
                const updated = (await this.graph(tx, id))!;
                return { applied: true, ready: operation === 'resume' ? ready.map(s => s.id) : [], rooms: operation === 'cancel' ? rooms : [], lifecycle: await this.view(tx, updated, actor, now) };
            }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
        });
        if (result.applied) {
            await notifyLifecycle('visit event', () => this.events.emitAsync(VISIT_UPDATED_EVENT, new VisitUpdatedEvent(id)));
            for (const room of result.rooms)
                await notifyLifecycle('queue event', () => this.events.emitAsync(ROOM_QUEUE_UPDATED_EVENT, new RoomQueueUpdatedEvent(room)));
            // Routing work is durable before dispatch. A listener failure leaves PENDING work for recovery.
            for (const step of result.ready) {
                try {
                    await this.events.emitAsync(VISIT_STEP_READY_EVENT, new VisitStepReadyEvent(step));
                }
                catch {
                    new Logger(VisitLifecycleService.name).error('Resume committed; durable pending routing requires recovery');
                }
            }
        }
        return { applied: result.applied, lifecycle: result.lifecycle };
    }
}

import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { lockLifecycle, retryLifecycle, notifyLifecycle } from '../../prisma/lifecycle-locks';
import { lifecycleNow } from '../../prisma/lifecycle-clock';
import { ActivityLogService } from '../activity-log/activity-log.service';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { lifecycleError } from './lifecycle-policy.service';
import { ROOM_QUEUE_UPDATED_EVENT, RoomQueueUpdatedEvent } from '../check-in/events/room-queue-updated.event';
import { VISIT_UPDATED_EVENT, VisitUpdatedEvent } from './events/visit-updated.event';
@Injectable()
export class LifecycleExpirationService {
    constructor(private readonly prisma: PrismaService, private readonly audit: ActivityLogService, private readonly events: EventEmitter2) { }
    async expire(assignmentId: number) {
        const hint = await this.prisma.visitAssignment.findUnique({ where: { id: assignmentId }, include: { visitStep: true } });
        if (!hint)
            return false;
        const applied = await retryLifecycle(() => this.prisma.transaction(async (tx) => {
            await lockLifecycle(tx, { visits: [hint.visitStep.visitId], rooms: [hint.roomId], runtimes: [hint.roomId], steps: [hint.visitStepId], assignments: [hint.id] });
            const a = await tx.visitAssignment.findUnique({ where: { id: hint.id }, include: { qrToken: true, queueEntry: true, roomRuntime: true, visitStep: { include: { visit: { include: { patient: true } } } } } });
            if (!a)
                return false;
            if (a.qrToken)
                await lockLifecycle(tx, { tokens: [a.qrToken.id] });
            await lockLifecycle(tx, { queueAssignments: [a.id] });
            const now = await lifecycleNow(tx), v = a.visitStep.visit;
            const policy = await tx.lifecyclePolicyConfig.findUnique({ where: { id: 1 } });
            if (!policy?.policyEnabled || !policy.expirationSchedulerEnabled || v.simulationRunId !== null || v.patient.simulationRunId !== null)
                return false;
            if (a.status !== 'WAITING' || !['WAITING', 'IN_PROGRESS'].includes(v.status))
                return false;
            if (!a.checkInDeadlineAt)
                lifecycleError(503, 'POLICY_NOT_READY');
            if (now < a.checkInDeadlineAt)
                return false;
            const active = await tx.visitAssignment.count({ where: { visitStep: { visitId: v.id }, status: { in: ['WAITING', 'CHECKED_IN', 'IN_PROGRESS'] } } });
            if (a.roomId !== hint.roomId || a.visitStepId !== hint.visitStepId || a.visitStep.status !== 'ASSIGNED' || a.queueEntry || a.roomRuntime || a.qrToken?.usedAt || a.checkedInAt || a.startedAt || a.completedAt || active !== 1)
                lifecycleError(409, 'LIFECYCLE_INTEGRITY_CONFLICT');
            const graph = await tx.visitStep.findMany({ where: { visitId: v.id }, include: { routingQueue: true, dependencies: true, assignments: { include: { queueEntry: true, roomRuntime: true } } } });
            if (graph.some(s => ['CHECKED_IN', 'IN_PROGRESS'].includes(s.status) || (s.id !== a.visitStepId && s.status === 'ASSIGNED') || (s.routingQueue && s.status !== 'READY') || s.assignments.some(other => other.queueEntry || other.roomRuntime)))
                lifecycleError(409, 'LIFECYCLE_INTEGRITY_CONFLICT');
            if (graph.some(s => s.status === 'READY' && s.dependencies.some(d => !graph.some(required => required.id === d.requiredStepId && ['COMPLETED', 'SKIPPED'].includes(required.status)))))
                lifecycleError(409, 'LIFECYCLE_INTEGRITY_CONFLICT');
            const changed = await tx.visitAssignment.updateMany({ where: { id: a.id, status: 'WAITING' }, data: { status: 'EXPIRED', expiredAt: now, cancelReason: null } });
            if (changed.count !== 1)
                lifecycleError(409, 'LIFECYCLE_INTEGRITY_CONFLICT');
            await tx.visitToken.deleteMany({ where: { visitAssignmentId: a.id } });
            await tx.visitStep.update({ where: { id: a.visitStepId }, data: { status: 'READY' } });
            await tx.routingQueue.deleteMany({ where: { visitStep: { visitId: v.id } } });
            await tx.visit.update({ where: { id: v.id }, data: { status: 'SUSPENDED', suspendedAt: now, lifecycleVersion: { increment: 1 } } });
            await this.audit.log({ action: 'ASSIGNMENT_EXPIRED_VISIT_SUSPENDED', entity: 'Visit', entityId: v.id, metadata: { actorType: 'SYSTEM', visitId: v.id, assignmentId: a.id, previousState: v.status, newState: 'SUSPENDED', priorLifecycleVersion: v.lifecycleVersion, newLifecycleVersion: v.lifecycleVersion + 1, operationAt: now.toISOString(), reason: 'ASSIGNMENT_DEADLINE_EXPIRED' } }, tx);
            return true;
        }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted }));
        if (applied) {
            await notifyLifecycle('expiration visit event', () => this.events.emitAsync(VISIT_UPDATED_EVENT, new VisitUpdatedEvent(hint.visitStep.visitId)));
            await notifyLifecycle('expiration room event', () => this.events.emitAsync(ROOM_QUEUE_UPDATED_EVENT, new RoomQueueUpdatedEvent(hint.roomId)));
        }
        return applied;
    }
}

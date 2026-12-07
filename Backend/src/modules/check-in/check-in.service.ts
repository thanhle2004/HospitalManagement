import { lifecycleNow } from '../../prisma/lifecycle-clock';
import { lifecycleError } from '../visits/lifecycle-policy.service';
import { isLifecycleContention, lockLifecycle, retryLifecycle, LifecycleContention, notifyLifecycle } from '../../prisma/lifecycle-locks';
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  HttpException,
  ServiceUnavailableException,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  AssignmentStatus,
  DeviceStatus,
  DeviceType,
  RoomStatus,
  CancelReason,
  QueueEntrySource,
  VisitStatus,
  VisitStepStatus,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { DevicesRepository } from '../devices/devices.repository';
import { VisitTokensRepository } from '../routing/repositories/visit-tokens.repository';
import { VisitAssignmentsRepository } from '../routing/repositories/visit-assignments.repository';
import { VisitStepsRepository } from '../visits/repositories/visit-steps.repository';
import { RoomQueueEntriesRepository } from './repositories/room-queue-entries.repository';
import { CheckInLogsRepository } from './repositories/check-in-logs.repository';
import { CheckInDto } from './dto/check-in.dto';
import { CheckInResponseDto } from './dto/check-in-response.dto';
import { VISIT_UPDATED_EVENT, VisitUpdatedEvent } from '../visits/events/visit-updated.event';
import {
  ROOM_QUEUE_UPDATED_EVENT,
  RoomQueueUpdatedEvent,
} from './events/room-queue-updated.event';

const TERMINAL_VISIT_STEP_STATUSES = new Set<VisitStepStatus>([
  VisitStepStatus.COMPLETED,
  VisitStepStatus.SKIPPED,
  VisitStepStatus.CANCELLED,
]);

@Injectable()
export class CheckInService {
  private readonly logger = new Logger(CheckInService.name);
  constructor(
    private readonly devicesRepository: DevicesRepository,
    private readonly visitTokensRepository: VisitTokensRepository,
    private readonly visitAssignmentsRepository: VisitAssignmentsRepository,
    private readonly visitStepsRepository: VisitStepsRepository,
    private readonly roomQueueEntriesRepository: RoomQueueEntriesRepository,
    private readonly checkInLogsRepository: CheckInLogsRepository,
    private readonly prisma: PrismaService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  /**
   * Assignment-scoped idempotency. A pre-read supplies lock IDs only; all
   * authorization/state reads happen AFTER locks in a fresh transaction.
   * Order: Visit -> Room -> Device -> Step -> Assignment -> Token -> Queue.
   * Under InnoDB REPEATABLE READ no consistent read precedes these locks.
   * Phase 1B must coordinate other lifecycle writers with this protocol.
   */
  async checkIn(deviceId: string, dto: CheckInDto, deviceTokenVersion?: number): Promise<CheckInResponseDto> {
    for (let attempt = 0; attempt < 3; attempt++) {
      let auditAssignmentId: number | undefined;
      try {
        const reference = await this.visitTokensRepository.findCheckInReference(dto.token);
        const outcome = await this.prisma.transaction(async (tx) => {
          if (!reference) throw new NotFoundException('Mã QR không tồn tại');
          const hint = reference.visitAssignment;
          await lockLifecycle(tx, {
            visits: [hint.visitStep.visitId], rooms: [hint.roomId], devices: [deviceId],
            steps: [hint.visitStepId], assignments: [reference.visitAssignmentId],
            tokens: [reference.id], queueAssignments: [reference.visitAssignmentId],
          });

          const device = await this.devicesRepository.findById(deviceId, tx);
          if (!device || device.status !== DeviceStatus.ACTIVE || device.type !== DeviceType.QR_SCANNER ||
              (deviceTokenVersion !== undefined && device.tokenVersion !== deviceTokenVersion)) {
            throw new ForbiddenException('Thiết bị không được phép check-in');
          }
          const token = await this.visitTokensRepository.findByToken(dto.token, tx);
          if (!token || token.id !== reference.id || token.visitAssignmentId !== reference.visitAssignmentId) {
            throw new NotFoundException('Mã QR không tồn tại');
          }
          const assignment = await this.visitAssignmentsRepository.findById(token.visitAssignmentId, tx);
          if (assignment) auditAssignmentId = assignment.id;
          // Authorize the room before revealing status, expiry or queue details.
          if (!assignment || assignment.roomId !== device.roomId || assignment.roomId !== hint.roomId) {
            throw new ForbiddenException('Thiết bị không được phép check-in tại phòng này');
          }
          if (assignment.visitStepId !== hint.visitStepId) throw new ConflictException('Dữ liệu check-in đã thay đổi');
          const step = await this.visitStepsRepository.findById(assignment.visitStepId, tx);
          if (!step || step.visitId !== hint.visitStep.visitId) throw new ConflictException('Dữ liệu check-in đã thay đổi');
          const visit = await tx.visit.findUnique({ where: { id: step.visitId } });
          const room = await tx.room.findUnique({ where: { id: assignment.roomId } });
          const patient = visit ? await tx.patient.findUnique({where:{id:visit.patientId}}) : null;
          const production = visit?.simulationRunId === null && patient?.simulationRunId === null;
          const policy = production ? await tx.lifecyclePolicyConfig.findUnique({where:{id:1}}) : null;
          const now = production && (policy?.policyEnabled || assignment.checkInDeadlineAt) ? await lifecycleNow(tx) : new Date();
          if (token.expiresAt < now) throw new ConflictException('Mã QR đã hết hạn');
          if (!visit || (visit.status !== VisitStatus.WAITING && visit.status !== VisitStatus.IN_PROGRESS)) {
            throw new ConflictException('Lượt khám không còn cho phép check-in');
          }
          if (!room || room.status !== RoomStatus.ACTIVE || room.roomTypeId !== step.roomTypeId) {
            throw new ConflictException('Phòng không còn cho phép check-in');
          }
          const queue = await tx.roomQueueEntry.findUnique({ where: { visitAssignmentId: assignment.id } });
          const replayStatus = assignment.status === AssignmentStatus.CHECKED_IN
            ? VisitStepStatus.CHECKED_IN
            : assignment.status === AssignmentStatus.IN_PROGRESS ? VisitStepStatus.IN_PROGRESS : null;
          if (replayStatus) {
            const success = await tx.checkInLog.findFirst({ where: { visitAssignmentId: assignment.id, success: true } });
            if (!token.usedAt || !assignment.checkedInAt || step.status !== replayStatus ||
                !queue || queue.roomId !== assignment.roomId || !success) {
              throw new ConflictException('Không thể xác nhận kết quả check-in đã ghi nhận');
            }
            return { created: false, visitId: step.visitId, response: {
              visitStepId: step.id, status: replayStatus, roomId: assignment.roomId, queuePosition: queue.position,
            } };
          }
          // COMPLETED has no queue receipt in the existing schema: fail closed,
          // never invent a position, recreate the queue or reverse the lifecycle.
          if (token.usedAt || assignment.status !== AssignmentStatus.WAITING ||
              step.status !== VisitStepStatus.ASSIGNED || queue || assignment.checkedInAt) {
            throw new ConflictException('Lượt khám này không ở trạng thái chờ check-in');
          }
          if (production && (policy?.policyEnabled || assignment.checkInDeadlineAt)) {
            if (!assignment.checkInDeadlineAt) lifecycleError(503,'POLICY_NOT_READY');
            if (now >= assignment.checkInDeadlineAt) lifecycleError(409,'ASSIGNMENT_DEADLINE_EXPIRED');
          }
          if (!await this.visitTokensRepository.consumeUnused(token.id, assignment.id, now, tx)) {
            throw new ConflictException('Mã QR không còn hợp lệ để check-in');
          }
          const assignmentClaim = await tx.visitAssignment.updateMany({
            where: { id: assignment.id, status: AssignmentStatus.WAITING, checkedInAt: null },
            data: { status: AssignmentStatus.CHECKED_IN, checkedInAt: now },
          });
          const stepClaim = await tx.visitStep.updateMany({
            where: { id: step.id, status: VisitStepStatus.ASSIGNED },
            data: { status: VisitStepStatus.CHECKED_IN },
          });
          if (assignmentClaim.count !== 1 || stepClaim.count !== 1) throw new ConflictException('Dữ liệu check-in đã thay đổi');
          const position = await this.roomQueueEntriesRepository.getNextPosition(assignment.roomId, tx);
          await this.roomQueueEntriesRepository.create({
            room: { connect: { id: assignment.roomId } },
            visitAssignment: { connect: { id: assignment.id } },
            position, source: QueueEntrySource.AUTO_CHECKIN,
          }, tx);
          await this.checkInLogsRepository.create({
            visitAssignment: { connect: { id: assignment.id } },
            device: { connect: { id: deviceId } }, success: true,
          }, tx);
          return { created: true, visitId: step.visitId, response: {
            visitStepId: step.id, status: VisitStepStatus.CHECKED_IN, roomId: assignment.roomId, queuePosition: position,
          } };
        });

        await Promise.all([
          this.bestEffort('heartbeat', () => this.devicesRepository.update(deviceId, { lastHeartbeatAt: new Date() })),
          ...(outcome.created ? [
            this.bestEffort('visit event', () => this.eventEmitter.emitAsync(VISIT_UPDATED_EVENT, new VisitUpdatedEvent(outcome.visitId))),
            this.bestEffort('queue event', () => this.eventEmitter.emitAsync(ROOM_QUEUE_UPDATED_EVENT, new RoomQueueUpdatedEvent(outcome.response.roomId))),
          ] : []),
        ]);
        return outcome.response;
      } catch (error) {
        if (this.isRetryableConflict(error)) {
          this.logger.warn(`Check-in transaction contention (attempt ${attempt + 1}/3)`);
          if (attempt < 2) {
            await new Promise((resolve) => setTimeout(resolve, 10 * (attempt + 1)));
            continue;
          }
          throw new ServiceUnavailableException('Check-in đang bận, vui lòng thử lại');
        }
        if (auditAssignmentId !== undefined && error instanceof HttpException) {
          await this.bestEffort('failure audit', () => this.checkInLogsRepository.create({
            visitAssignment: { connect: { id: auditAssignmentId! } },
            device: { connect: { id: deviceId } }, success: false,
            errorMessage: `Check-in rejected (HTTP ${error.getStatus()})`,
          }));
        }
        throw error;
      }
    }
    throw new ServiceUnavailableException('Check-in đang bận, vui lòng thử lại');
  }

  private isRetryableConflict(error: unknown): boolean {
    return isLifecycleContention(error);
  }

  private async bestEffort(operation: string, work: () => Promise<unknown>): Promise<void> {
    try { await work(); }
    catch { this.logger.warn(`Check-in ${operation} failed; committed business state is unchanged`); }
  }


  /**
   * Policy no-show: a patient who does not scan the QR cancels the entire
   * visit. Every non-terminal step and active assignment is cancelled in the
   * same transaction; QR tokens, routing entries, physical queue entries and
   * RoomRuntime claims are removed so the patient contributes no phantom
   * load. CANCELLED is deliberately terminal and does not unlock downstream
   * dependencies.
   */
  async cancelNoShow(visitId: string, visitStepId: number): Promise<boolean> {
    const releasedRoomIds = await retryLifecycle(async () => {
      const hints = await this.prisma.visitAssignment.findMany({where:{visitStep:{visitId}},select:{roomId:true}});
      const rooms = [...new Set(hints.map(a => a.roomId))];
      return this.prisma.transaction(async (tx) => {
      await lockLifecycle(tx, {visits:[visitId], rooms, runtimes:rooms});
      const visit = await tx.visit.findUnique({where:{id:visitId}});
      if (!visit || visit.status === VisitStatus.CANCELLED || visit.status === VisitStatus.COMPLETED) return null;
      const steps = await tx.visitStep.findMany({
        where: { visitId },
        select: {
          id: true,
          status: true,
          assignments: {
            where: {
              status: {
                in: [
                  AssignmentStatus.WAITING,
                  AssignmentStatus.CHECKED_IN,
                  AssignmentStatus.IN_PROGRESS,
                ],
              },
            },
            select: { id: true, roomId: true, status: true },
          },
        },
      });
      const triggeringStep = steps.find((step) => step.id === visitStepId);
      if (
        !triggeringStep ||
        !triggeringStep.assignments.some(
          (assignment) => assignment.status === AssignmentStatus.WAITING,
        )
      ) {
        return null;
      }

      const activeAssignments = steps.flatMap((step) => step.assignments);
      if (activeAssignments.some(a => !rooms.includes(a.roomId))) throw new LifecycleContention('Visit room graph changed');
      const assignmentIds = activeAssignments.map((assignment) => assignment.id);
      const nonTerminalStepIds = steps
        .filter((step) => !TERMINAL_VISIT_STEP_STATUSES.has(step.status))
        .map((step) => step.id);

      if (assignmentIds.length > 0) {
        await tx.roomQueueEntry.deleteMany({
          where: { visitAssignmentId: { in: assignmentIds } },
        });
        await tx.visitToken.deleteMany({
          where: { visitAssignmentId: { in: assignmentIds } },
        });
        await tx.roomRuntime.updateMany({
          where: { currentVisitAssignmentId: { in: assignmentIds } },
          data: { currentVisitAssignmentId: null, version: { increment: 1 } },
        });
        await tx.visitAssignment.updateMany({
          where: { id: { in: assignmentIds } },
          data: {
            status: AssignmentStatus.CANCELLED,
            cancelReason: CancelReason.NO_SHOW_TIMEOUT,
            cancelledAt: new Date(),
          },
        });
      }
      if (nonTerminalStepIds.length > 0) {
        await tx.routingQueue.deleteMany({
          where: { visitStepId: { in: nonTerminalStepIds } },
        });
        await tx.visitStep.updateMany({
          where: { id: { in: nonTerminalStepIds } },
          data: { status: VisitStepStatus.CANCELLED },
        });
      }
      await tx.visit.update({
        where: { id: visitId },
        data: { status: VisitStatus.CANCELLED, cancelledAt: new Date() },
      });

      return Array.from(new Set(activeAssignments.map((assignment) => assignment.roomId)));
      });
    });

    if (releasedRoomIds === null) return false;
    await notifyLifecycle('visit event', () => this.eventEmitter.emitAsync(VISIT_UPDATED_EVENT, new VisitUpdatedEvent(visitId)));
    for (const roomId of releasedRoomIds) {
      await notifyLifecycle('room queue event', () => this.eventEmitter.emitAsync(ROOM_QUEUE_UPDATED_EVENT, new RoomQueueUpdatedEvent(roomId)));
    }
    return true;
  }
}

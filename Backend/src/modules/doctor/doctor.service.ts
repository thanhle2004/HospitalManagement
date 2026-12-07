import { lockLifecycle, retryLifecycle, LifecycleContention, notifyLifecycle } from '../../prisma/lifecycle-locks';
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { AssignmentStatus, Prisma, UserStatus, VisitStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { DoctorAssignmentsRepository } from '../doctor-assignments/repositories/doctor-assignments.repository';
import { VisitAssignmentsRepository } from '../routing/repositories/visit-assignments.repository';
import { RoomQueueEntriesRepository } from '../check-in/repositories/room-queue-entries.repository';
import { RoomRuntimeRepository } from '../rooms/room-runtime.repository';
import { VisitStepsRepository } from '../visits/repositories/visit-steps.repository';
import { VisitsService } from '../visits/visits.service';
import { DoctorQueueEntryDto } from './dto/doctor-queue-entry.dto';
import { ExamActionResponseDto } from './dto/exam-action-response.dto';
import { DoctorAssignmentResponseDto } from '../doctor-assignments/dto/doctor-assignment-response.dto';
import { DoctorAssignmentsMapper } from '../doctor-assignments/doctor-assignments.mapper';
import {
  VISIT_STEP_READY_EVENT,
  VisitStepReadyEvent,
} from '../visits/events/visit-step-ready.event';
import { VISIT_UPDATED_EVENT, VisitUpdatedEvent } from '../visits/events/visit-updated.event';
import {
  ROOM_QUEUE_UPDATED_EVENT,
  RoomQueueUpdatedEvent,
} from '../check-in/events/room-queue-updated.event';


@Injectable()
export class DoctorService {
  constructor(
    private readonly doctorAssignmentsRepository: DoctorAssignmentsRepository,
    private readonly visitAssignmentsRepository: VisitAssignmentsRepository,
    private readonly roomQueueEntriesRepository: RoomQueueEntriesRepository,
    private readonly roomRuntimeRepository: RoomRuntimeRepository,
    private readonly visitStepsRepository: VisitStepsRepository,
    private readonly visitsService: VisitsService,
    private readonly prisma: PrismaService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async getMyDutyAssignments(
    doctorId: string,
  ): Promise<DoctorAssignmentResponseDto[]> {
    const assignments =
      await this.doctorAssignmentsRepository.findCurrentAndUpcomingForDoctor(
        doctorId,
      );
    return DoctorAssignmentsMapper.toResponseDtoList(assignments);
  }

  async confirmDutyRoom(
    doctorId: string,
    assignmentId: number,
    tokenVersion?: number,
  ): Promise<DoctorAssignmentResponseDto> {
    return retryLifecycle(async () => {
      const hint = await this.doctorAssignmentsRepository.findById(assignmentId);
      if (!hint) throw new NotFoundException('Ca trực không tồn tại');
      return this.prisma.transaction(async tx => {
        await lockLifecycle(tx, {rooms:[hint.roomId], users:[doctorId], duties:[assignmentId]});
        await this.assertCurrentDoctor(doctorId, tx, tokenVersion);
        const assignment = await this.doctorAssignmentsRepository.findById(assignmentId, tx);
        if (!assignment || assignment.doctorId !== doctorId || assignment.roomId !== hint.roomId) throw new NotFoundException('Ca trực không tồn tại');
        const now = new Date();
        if (assignment.startTime > now) throw new ConflictException('Ca trực chưa bắt đầu');
        if (assignment.endTime && assignment.endTime <= now) throw new ConflictException('Ca trực đã kết thúc');
        if (!assignment.roomConfirmedAt) await this.doctorAssignmentsRepository.confirmRoom(assignmentId, now, tx);
        const confirmed = await this.doctorAssignmentsRepository.findById(assignmentId, tx);
        return DoctorAssignmentsMapper.toResponseDto(confirmed!);
      });
    });
  }

  /** §4 "Xem danh sách bệnh nhân đang chờ tại phòng khám được phân công" */
  async getMyQueue(doctorId: string): Promise<DoctorQueueEntryDto[]> {
    const roomIds = await this.doctorAssignmentsRepository.findActiveRoomIdsForDoctor(
      doctorId,
    );
    const entries = await this.roomQueueEntriesRepository.findAllByRoomsWithDetails(
      roomIds,
    );

    return entries.map((entry) => ({
      queueEntryId: entry.id,
      position: entry.position,
      visitAssignmentId: entry.visitAssignmentId,
      visitStepId: entry.visitAssignment.visitStep.id,
      status: entry.visitAssignment.status,
      room: {
        id: entry.room.id,
        roomNumber: entry.room.roomNumber,
        name: entry.room.name,
      },
      roomType: {
        id: entry.visitAssignment.visitStep.roomType.id,
        name: entry.visitAssignment.visitStep.roomType.name,
      },
      patient: {
        id: entry.visitAssignment.visitStep.visit.patient.id,
        fullName: entry.visitAssignment.visitStep.visit.patient.fullName,
        phone: entry.visitAssignment.visitStep.visit.patient.phone,
      },
      checkedInAt: entry.visitAssignment.checkedInAt,
    }));
  }

  async startExam(doctorId: string, visitAssignmentId: number, tokenVersion?: number): Promise<ExamActionResponseDto> {
    await this.transitionExam(doctorId, visitAssignmentId, false, tokenVersion);
    return {visitAssignmentId, status:AssignmentStatus.IN_PROGRESS};
  }

  async completeExam(doctorId: string, visitAssignmentId: number, tokenVersion?: number): Promise<ExamActionResponseDto> {
    await this.transitionExam(doctorId, visitAssignmentId, true, tokenVersion);
    return {visitAssignmentId, status:AssignmentStatus.COMPLETED};
  }

  private async transitionExam(doctorId: string, id: number, complete: boolean, tokenVersion?: number): Promise<void> {
    const outcome = await retryLifecycle(async () => {
      const hint = await this.visitAssignmentsRepository.findByIdWithStep(id);
      if (!hint) throw new NotFoundException('VisitAssignment không tồn tại');
      return this.prisma.transaction(async tx => {
        await lockLifecycle(tx, {visits:[hint.visitStep.visitId], rooms:[hint.roomId], users:[doctorId],
          runtimes:[hint.roomId], steps:[hint.visitStep.id], assignments:[id], queueAssignments:[id]});
        await this.assertCurrentDoctor(doctorId, tx, tokenVersion);
        await this.assertDoctorOnDutyAtRoom(doctorId, hint.roomId, tx);
        const assignment = await this.visitAssignmentsRepository.findByIdWithStep(id, tx);
        if (!assignment || assignment.roomId !== hint.roomId || assignment.visitStep.id !== hint.visitStep.id || assignment.visitStep.visitId !== hint.visitStep.visitId) throw new LifecycleContention('Assignment identity changed');
        const visit = await tx.visit.findUnique({where:{id:assignment.visitStep.visitId}});
        if (!visit || visit.status === VisitStatus.CANCELLED || visit.status === VisitStatus.COMPLETED || visit.status === VisitStatus.SUSPENDED) throw new ConflictException('Visit đã kết thúc');
        const expected = complete ? AssignmentStatus.IN_PROGRESS : AssignmentStatus.CHECKED_IN;
        if (assignment.status !== expected || assignment.visitStep.status !== expected) throw new ConflictException('Trạng thái lượt khám không còn cho phép thao tác này');
        const queue = await tx.roomQueueEntry.findUnique({where:{visitAssignmentId:id}});
        if (!queue || queue.roomId !== assignment.roomId) throw new ConflictException('Hàng đợi không nhất quán');
        await this.roomRuntimeRepository.ensureExists(assignment.roomId, tx);
        const runtime = await this.roomRuntimeRepository.findByRoomId(assignment.roomId, tx);
        if (!runtime || (complete ? runtime.currentVisitAssignmentId !== id : runtime.currentVisitAssignmentId !== null)) throw new ConflictException('Phòng đang khám 1 bệnh nhân khác hoặc trạng thái phòng không nhất quán');
        if (!complete && await tx.visitAssignment.count({where:{roomId:assignment.roomId,status:AssignmentStatus.IN_PROGRESS}})) throw new ConflictException('Phòng đang khám 1 bệnh nhân khác');
        const claimed = await this.roomRuntimeRepository.trySetCurrentAssignment(assignment.roomId, complete ? null : id, runtime.version, tx);
        if (!claimed) throw new LifecycleContention('Runtime version changed');
        const now = new Date();
        const status = complete ? AssignmentStatus.COMPLETED : AssignmentStatus.IN_PROGRESS;
        const a = await tx.visitAssignment.updateMany({where:{id,status:expected},data:{status,...(complete ? {completedAt:now} : {startedAt:now,doctorId})}});
        const step = await tx.visitStep.updateMany({where:{id:assignment.visitStep.id,status:expected},data:{status,...(complete ? {completedAt:now} : {})}});
        if (a.count !== 1 || step.count !== 1) throw new LifecycleContention('Lifecycle claim changed');
        let readyStepIds: number[] = [];
        if (complete) {
          await this.roomQueueEntriesRepository.deleteByVisitAssignment(id, tx);
          readyStepIds = await this.visitsService.resolveDependenciesAndCheckCompletion(assignment.visitStep.visitId, tx);
        }
        return {visitId:assignment.visitStep.visitId, roomId:assignment.roomId, stepId:assignment.visitStep.id, readyStepIds};
      });
    }, () => new ConflictException('Xung đột đồng thời — vui lòng thử lại'));
    await notifyLifecycle('visit event', () => this.eventEmitter.emitAsync(VISIT_UPDATED_EVENT, new VisitUpdatedEvent(outcome.visitId)));
    if (complete) {
      await notifyLifecycle('room queue event', () => this.eventEmitter.emitAsync(ROOM_QUEUE_UPDATED_EVENT, new RoomQueueUpdatedEvent(outcome.roomId)));
      // Business follow-up, NOT telemetry. Completion has already committed;
      // pending routing rows/cron retain the existing recovery boundary.
      try {
        for (const stepId of outcome.readyStepIds.length ? outcome.readyStepIds : [outcome.stepId]) {
          await this.eventEmitter.emitAsync(VISIT_STEP_READY_EVENT, new VisitStepReadyEvent(stepId));
        }
      } catch (error) {
        new Logger(DoctorService.name).error('Examination committed; routing follow-up failed. Pending routing requires recovery.');
        throw error;
      }
    }
  }

  private async assertCurrentDoctor(doctorId: string, tx: Prisma.TransactionClient, tokenVersion?: number): Promise<void> {
    const user = await tx.user.findUnique({where:{id:doctorId}});
    if (!user || user.status !== UserStatus.ACTIVE || (tokenVersion !== undefined && user.tokenVersion !== tokenVersion)) throw new ForbiddenException('Tài khoản không còn được phép thực hiện thao tác');
  }

  private async assertDoctorOnDutyAtRoom(doctorId: string, roomId: number, tx: Prisma.TransactionClient): Promise<void> {
    const rooms = await this.doctorAssignmentsRepository.findActiveRoomIdsForDoctor(doctorId, tx);
    if (!rooms.includes(roomId)) throw new ForbiddenException('Bạn chưa xác nhận có mặt tại phòng trực được phân công');
  }
}

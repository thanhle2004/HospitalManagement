import { PrismaService } from '../../prisma/prisma.service';
import { lockLifecycle, retryLifecycle, notifyLifecycle } from '../../prisma/lifecycle-locks';
import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { EventEmitter2 } from "@nestjs/event-emitter";
import { AssignmentStatus } from "@prisma/client";
import { RoomQueueEntriesRepository } from "../check-in/repositories/room-queue-entries.repository";
import { ActivityLogService } from "../activity-log/activity-log.service";
import { AdminQueueEntryDto } from "./dto/admin-queue-entry.dto";
import { AuditAction } from "../activity-log/audit-action.catalog";
import {
  ROOM_QUEUE_UPDATED_EVENT,
  RoomQueueUpdatedEvent,
} from "../check-in/events/room-queue-updated.event";

@Injectable()
export class AdminQueueService {
  constructor(
    private readonly roomQueueEntriesRepository: RoomQueueEntriesRepository,
    private readonly activityLogService: ActivityLogService,
    private readonly eventEmitter: EventEmitter2,
    private readonly prisma: PrismaService,
  ) {}

  /** §3 "Xem hàng đợi thời gian thực tại từng phòng khám" — toàn viện, không lọc theo phòng nào */
  async getFullQueueOverview(): Promise<AdminQueueEntryDto[]> {
    const entries = await this.roomQueueEntriesRepository.findAllWithDetails();

    return entries.map((entry) => ({
      queueEntryId: entry.id,
      position: entry.position,
      source: entry.source,
      visitAssignmentId: entry.visitAssignmentId,
      visitStepId: entry.visitAssignment.visitStep.id,
      // [SỬA] Thêm status — cho phép FE tách "đang chờ" (WAITING/CHECKED_IN)
      // khỏi "đang được khám" (IN_PROGRESS) từ CÙNG 1 danh sách, không cần
      // gọi thêm API nào khác.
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

  /**
   * §3 "Can thiệp thủ công trong trường hợp đặc biệt (ví dụ cấp cứu)" —
   * đưa 1 bệnh nhân lên đầu hàng đợi của đúng phòng nó đang chờ.
   */
  async moveToFront(adminUserId: string, queueEntryId: number): Promise<void> {
    await this.reorder(adminUserId, queueEntryId);
  }

  async moveAfter(adminUserId: string, queueEntryId: number, targetQueueEntryId: number): Promise<void> {
    if (queueEntryId === targetQueueEntryId) throw new BadRequestException('Không thể chèn 1 entry ngay sau chính nó');
    await this.reorder(adminUserId, queueEntryId, targetQueueEntryId);
  }

  private async reorder(adminUserId: string, queueEntryId: number, targetQueueEntryId?: number): Promise<void> {
    const roomId = await retryLifecycle(async () => {
      const hint = await this.roomQueueEntriesRepository.findByIdWithAssignment(queueEntryId);
      if (!hint) throw new NotFoundException('RoomQueueEntry không tồn tại');
      return this.prisma.transaction(async tx => {
        // Queue-only operation: never acquires a Visit lock after this Room lock.
        await lockLifecycle(tx, { rooms: [hint.roomId] });
        const entry = await this.roomQueueEntriesRepository.findByIdWithAssignment(queueEntryId, tx);
        if (!entry || entry.roomId !== hint.roomId || entry.visitAssignmentId !== hint.visitAssignmentId) {
          throw new NotFoundException('RoomQueueEntry đã thay đổi hoặc không tồn tại');
        }
        this.assertCanReorder(entry.visitAssignment.status);
        if (entry.roomId !== entry.visitAssignment.roomId) throw new BadRequestException('Hàng đợi không nhất quán');
        let newPosition: number;
        if (targetQueueEntryId !== undefined) {
          const target = await this.roomQueueEntriesRepository.findByIdWithAssignment(targetQueueEntryId, tx);
          if (!target) throw new NotFoundException('RoomQueueEntry đích không tồn tại');
          if (entry.roomId !== target.roomId || target.visitAssignment.roomId !== target.roomId) {
            throw new BadRequestException('2 entry phải cùng thuộc 1 phòng khám');
          }
          const next = await this.roomQueueEntriesRepository.findNextAfter(target.roomId, target.position, tx);
          newPosition = next ? (target.position + next.position) / 2 : target.position + 1;
          if (!Number.isFinite(newPosition) || newPosition <= target.position || (next && newPosition >= next.position)) {
            throw new BadRequestException('Không còn khoảng cách vị trí hợp lệ để chèn');
          }
        } else {
          const min = await this.roomQueueEntriesRepository.getMinPosition(entry.roomId, tx);
          newPosition = (min ?? entry.position) - 1;
          if (!Number.isFinite(newPosition) || newPosition >= (min ?? entry.position)) {
            throw new BadRequestException('Không còn khoảng cách vị trí hợp lệ để chèn');
          }
        }
        await this.roomQueueEntriesRepository.updatePosition(queueEntryId, newPosition, tx);
        await this.activityLogService.log({
          userId: adminUserId,
          action: targetQueueEntryId === undefined ? AuditAction.ROOM_QUEUE_MOVE_TO_FRONT : AuditAction.ROOM_QUEUE_MOVE_AFTER,
          entity: 'RoomQueueEntry', entityId: String(queueEntryId),
          metadata: { roomId: entry.roomId, queueEntryId, oldPosition: entry.position, newPosition,
            ...(targetQueueEntryId === undefined ? {} : {afterQueueEntryId: targetQueueEntryId}) },
        }, tx);
        return entry.roomId;
      });
    });
    await notifyLifecycle('room queue event', () => this.eventEmitter.emitAsync(ROOM_QUEUE_UPDATED_EVENT, new RoomQueueUpdatedEvent(roomId)));
  }

  private assertCanReorder(status: AssignmentStatus): void {
    if (status === AssignmentStatus.IN_PROGRESS) {
      throw new BadRequestException(
        "Không thể đổi vị trí bệnh nhân đang được khám",
      );
    }
    if (
      status === AssignmentStatus.COMPLETED ||
      status === AssignmentStatus.CANCELLED ||
      status === AssignmentStatus.EXPIRED
    ) {
      throw new BadRequestException(
        "Không thể đổi vị trí bệnh nhân đã rời hàng đợi",
      );
    }
  }

}

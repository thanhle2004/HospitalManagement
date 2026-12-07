import { Injectable } from '@nestjs/common';
import { Prisma, VisitToken } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';

type Db = PrismaService | Prisma.TransactionClient;

@Injectable()
export class VisitTokensRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(
    data: Prisma.VisitTokenCreateInput,
    db: Db = this.prisma,
  ): Promise<VisitToken> {
    return db.visitToken.create({ data });
  }

  /** Dùng ở Phase 7 (Check-in) để tra token quét được từ QR */
  findByToken(token: string, db: Db = this.prisma): Promise<VisitToken | null> {
    return db.visitToken.findUnique({ where: { token } });
  }

  /** Routing hints only; callers must lock and re-read before authorization. */
  findCheckInReference(token: string) {
    return this.prisma.visitToken.findUnique({
      where: { token },
      select: {
        id: true,
        visitAssignmentId: true,
        visitAssignment: {
          select: { roomId: true, visitStepId: true, visitStep: { select: { visitId: true } } },
        },
      },
    });
  }

  /** Must share the transaction that changes status, enqueues and audits. */
  async consumeUnused(id: string, assignmentId: number, at: Date, db: Prisma.TransactionClient): Promise<boolean> {
    const result = await db.visitToken.updateMany({
      where: { id, visitAssignmentId: assignmentId, usedAt: null, expiresAt: { gte: at } },
      data: { usedAt: at },
    });
    return result.count === 1;
  }
}

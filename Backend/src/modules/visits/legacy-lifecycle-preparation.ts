import { ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { lockLifecycle } from '../../prisma/lifecycle-locks';
import { lifecycleNow } from '../../prisma/lifecycle-clock';
import { generateQrToken } from '../routing/utils/generate-qr-token.util';
import { ActivityLogService } from '../activity-log/activity-log.service';
import { ActivityLogsRepository } from '../activity-log/activity-logs.repository';
import { PrismaService } from '../../prisma/prisma.service';

export interface LegacyPreparation {
  assignmentId: number;
  activationAt: Date;
  replaceQr: boolean;
  noticeReference: string;
}

/** Operational cutover primitive; no HTTP endpoint or automatic startup caller.
 * Caller must quiesce allocations/scans and authorize the explicit cohort.
 * Visit ownership fences both the immutable receipt and assignment mutation.
 */
export async function prepareLegacyAssignment(tx: Prisma.TransactionClient, input: LegacyPreparation) {
  if (!Number.isFinite(input.activationAt.getTime()) || !input.noticeReference.trim() || input.noticeReference.length > 500) {
    throw new ConflictException('Explicit activation time and notice reference required');
  }
  const hint = await tx.visitAssignment.findUnique({where:{id:input.assignmentId},include:{visitStep:true}});
  if (!hint) throw new ConflictException('Legacy assignment missing');
  await lockLifecycle(tx,{visits:[hint.visitStep.visitId],rooms:[hint.roomId],runtimes:[hint.roomId],steps:[hint.visitStepId],assignments:[hint.id]});
  const assignment = await tx.visitAssignment.findUniqueOrThrow({where:{id:hint.id},include:{qrToken:true,queueEntry:true,roomRuntime:true,visitStep:{include:{visit:{include:{patient:true}}}}}});
  if (assignment.qrToken) await lockLifecycle(tx,{tokens:[assignment.qrToken.id]});
  const now = await lifecycleNow(tx);
  const visit = assignment.visitStep.visit;
  if (visit.simulationRunId !== null || visit.patient.simulationRunId !== null) return {applied:false, disposition:'SYNTHETIC_EXCLUDED'};
  const receipt = await tx.activityLog.findFirst({where:{action:'LIFECYCLE_LEGACY_PREPARED',entity:'VisitAssignment',entityId:String(assignment.id)}});
  if (receipt) return {applied:false, disposition:'ALREADY_PREPARED'};
  const policy = await tx.lifecyclePolicyConfig.findUnique({where:{id:1}});
  if (!policy || policy.policyEnabled || policy.expirationSchedulerEnabled) throw new ConflictException('Cutover requires both flags OFF');
  if (assignment.checkInDeadlineAt !== null) throw new ConflictException('Existing deadline has no preparation receipt');
  if (assignment.status !== 'WAITING') return {applied:false,disposition:'HISTORY_PRESERVED'};
  const active = await tx.visitAssignment.count({where:{visitStep:{visitId:visit.id},status:{in:['WAITING','CHECKED_IN','IN_PROGRESS']}}});
  if (!['WAITING','IN_PROGRESS'].includes(visit.status) || assignment.visitStep.status !== 'ASSIGNED' || active !== 1 ||
      assignment.qrToken?.usedAt || assignment.queueEntry || assignment.roomRuntime || assignment.checkedInAt || assignment.startedAt || assignment.completedAt) {
    throw new ConflictException('Legacy integrity exception requires manual resolution');
  }
  const deadline = new Date(input.activationAt.getTime()+600_000);
  if (now >= deadline) throw new ConflictException('Announced grace window elapsed');
  const compatible = assignment.qrToken && assignment.qrToken.expiresAt >= deadline;
  if (!compatible && !input.replaceQr) return {applied:false,disposition:'QR_COHORT_DEFERRED'};
  if (!compatible) {
    await tx.visitToken.deleteMany({where:{visitAssignmentId:assignment.id}});
    await tx.visitToken.create({data:{visitAssignmentId:assignment.id,token:generateQrToken(),expiresAt:new Date(Math.max(now.getTime(),input.activationAt.getTime())+1_800_000)}});
  }
  await tx.visitAssignment.update({where:{id:assignment.id},data:{checkInDeadlineAt:deadline}});
  const audit = new ActivityLogService(new ActivityLogsRepository(tx as PrismaService));
  await audit.log({action:'LIFECYCLE_LEGACY_PREPARED',entity:'VisitAssignment',entityId:String(assignment.id),metadata:{actorType:'SYSTEM',visitId:visit.id,assignmentId:assignment.id,activationAt:input.activationAt.toISOString(),operationAt:now.toISOString(),checkInDeadlineAt:deadline.toISOString(),graceSeconds:600,qrReplaced:!compatible,noticeReference:input.noticeReference}},tx);
  return {applied:true,disposition:compatible?'QR_PRESERVED':'QR_REPLACED'};
}

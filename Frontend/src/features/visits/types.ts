export type VisitStatus = "SUSPENDED" | "CREATED" | "WAITING" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";

export interface VisitSummary {
  id: string;
  status: VisitStatus;
  flow: { id: number; code: string; name: string };
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
}

export interface LifecycleView {
  visitId:string;
  status:VisitStatus;
  lifecycleVersion:number;
  serverTime:string;
  suspendedAt:string|null;
  suspensionReason:string|null;
  canResume:boolean;
  canCancel:boolean;
  ineligibilityCode:string|null;
  routing:{state:string};
  currentAssignment:{id:number;visitStepId:number;status:string;assignedAt:string;checkInDeadlineAt:string|null;deadlineElapsed:boolean;room:{id:number;roomNumber:string;name:string};qrAvailable:boolean;qrExpiresAt:string|null}|null;
  latestExpiredAssignment:{id:number;status:'EXPIRED';expiredAt:string|null}|null;
}
export interface LifecycleMutation {applied:boolean;lifecycle:LifecycleView}

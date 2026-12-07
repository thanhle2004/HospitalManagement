import { apiFetch } from "@/lib/api-client";
import type { VisitSummary, LifecycleView, LifecycleMutation } from "./types";

export const visitsApi = {
  lifecycle: (id:string) => apiFetch<LifecycleView>(`/visits/${encodeURIComponent(id)}/lifecycle`,{cache:'no-store'}),
  resume: (id:string,expectedLifecycleVersion:number) => apiFetch<LifecycleMutation>(`/visits/${encodeURIComponent(id)}/resume`,{method:'POST',body:JSON.stringify({expectedLifecycleVersion,reason:'PATIENT_REQUEST'})}),
  cancel: (id:string,expectedLifecycleVersion:number,reasonCode:'PATIENT_REQUEST'|'PATIENT_LEFT'|'ADMINISTRATIVE',reason:string) => apiFetch<LifecycleMutation>(`/visits/${encodeURIComponent(id)}/cancel`,{method:'POST',body:JSON.stringify({expectedLifecycleVersion,reasonCode,reason})}),
  /** [Staff] Toàn bộ Visit trong hệ thống — dùng cho giám sát/dashboard */
  listAll: () => apiFetch<VisitSummary[]>("/visits"),
};

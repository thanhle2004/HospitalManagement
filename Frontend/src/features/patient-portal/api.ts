import type { LifecycleView, LifecycleMutation } from '@/features/visits/types';
import { patientRequest } from "@/features/patient-auth/api";
import type {
  PatientService,
  PatientServiceDetail,
  PatientVisit,
  PatientVisitDetail,
} from "./types";

const portalFetch = <T>(path: string, options: RequestInit = {}) =>
  patientRequest<T>(`/api/patient/backend${path}`, options);

export const patientPortalApi = {
  lifecycle: (id:string) => portalFetch<LifecycleView>(`/visits/me/${encodeURIComponent(id)}/lifecycle`,{cache:'no-store'}),
  resume: (id:string,expectedLifecycleVersion:number) => portalFetch<LifecycleMutation>(`/visits/me/${encodeURIComponent(id)}/resume`,{method:'POST',body:JSON.stringify({expectedLifecycleVersion})}),
  cancel: (id:string,expectedLifecycleVersion:number) => portalFetch<LifecycleMutation>(`/visits/me/${encodeURIComponent(id)}/cancel`,{method:'POST',body:JSON.stringify({expectedLifecycleVersion,reasonCode:'PATIENT_LEFT'})}),
  services: () => portalFetch<PatientService[]>("/patient/flows"),
  serviceDetail: (id: number) =>
    portalFetch<PatientServiceDetail>(`/patient/flows/${id}`),
  visits: () => portalFetch<PatientVisit[]>("/visits/me"),
  visitDetail: (id: string) => portalFetch<PatientVisitDetail>(`/visits/me/${id}`),
  createVisit: (flowId: number) =>
    portalFetch<PatientVisitDetail>("/visits", {
      method: "POST",
      body: JSON.stringify({ flowId }),
    }),
};

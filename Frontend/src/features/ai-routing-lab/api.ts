import { apiFetch } from '@/lib/api-client';
import type { BenchmarkRunResult, BenchmarkWorkflow, BenchmarkProcessingProfile } from '@/features/simulation/types';

export interface LabPolicy {
  policyId: string; displayName: string; category: string; phase: string; description: string;
  available: boolean; availability: string; unavailableReason: string | null;
  readinessRefreshing?: boolean;
  trainingRequirement: boolean; checkpointId: string | null; checkpointHash?: string;
  architecture?: string; historicalVerdict: string; runtimeDependency: string;
  observationSchema: string; actionSpace: string; normalization: string;
  supportedConfigurations: string; knownLimitations: string;
  training: { status?: string; steps: number | null; episodes: number | null; epochs: number | null; meanReward: number | null } | null;
  trainingHistory?: { source: string; rewardMeaning: string; rows: { step: number | null; epoch: number | null; reward: number | null; trainingLoss: number | null; validationLoss: number | null }[] } | null;
}
export interface LabConfig { policyId: string; baseline: 'SYSTEM'; patientCount: number; seed: number; workflow: BenchmarkWorkflow; processingProfile: BenchmarkProcessingProfile; roomAllocation: 'BALANCED' | 'UNEVEN' }
export type Diagnostics = { [key: string]: number | string | Record<string, number> | null; meanPlanningMs: number | null; p95PlanningMs: number | null }
export interface LabResult { diagnostics?: Diagnostics | null; simulationTimeMs?: number; policyId: string; scenarioHash: string; metrics: BenchmarkRunResult['metrics']; completedServiceWaitObservations: number; invalidActions: number; totalRuntimeMs: number; inferenceLatencyMs: number | null; totalInferenceMs?: number | null }
export interface LabRun { id: string; config: LabConfig; status: 'RUNNING' | 'COMPLETED' | 'FAILED' | 'CANCELLED'; error?: string; invalidActions: number; progress: { fraction: number; trajectory?: string; decisions?: number }; result?: { results: LabResult[]; scenarioHash: string; decisionSampling: string; totalPairedRuntimeMs?: number; checkpoint?: { initializationMs: number; parameterHash: string; parametersFrozen: boolean }; parameterIntegrity?: { parametersUnchanged: boolean; parameterHash: string } }; executionTimestamp: string; policyVersion: string; metricVersion: string; checkpointHash?: string }
export interface Decision { observation?: Record<string, unknown>; trajectory: string; index: number; simTimeMs: number; patientId: string; readySteps: string[]; candidates: { visitStepId: string; roomId: string; estimatedWaitSeconds: number }[]; selectedAction: { visitStepId: string; roomId: string }; systemOnCurrentState: { visitStepId: string; roomId: string }; agrees: boolean; maskValid: boolean; inferenceLatencyMs: number | null; planningLatencyMs?: number | null; observableStateHash?: string; diagnostics?: { kind?: string; reason?: string; conditionRule?: string; scoreMeaning?: string; thresholdMs?: number; explicitFallback?: boolean; candidateScores?: { index: number; valueSeconds: number; action: {visitStepId: string; roomId: string} }[]; [key: string]: unknown } }
export type ResearchSourceStatus = 'AVAILABLE' | 'NOT_INCLUDED' | 'LOAD_FAILED';
export interface LabHistory { availability?: { status: ResearchSourceStatus | 'PARTIAL'; message: string; reports: ResearchSourceStatus; reportsError?: string }; phases: { source: string; title: string; content: string; sha256: string }[]; artifacts: { source: string; status?: ResearchSourceStatus; sha256?: string; data?: unknown; unavailable?: boolean; error?: string }[];diagnostics: string[]; conclusion: string }
const base = '/simulation/ai-routing-lab';
export const labApi = {
  policies: () => apiFetch<LabPolicy[]>(`${base}/policies`),
  history: () => apiFetch<LabHistory>(`${base}/history`),
  start: (config: LabConfig) => apiFetch<{ id: string }>(`${base}/runs`, { method: 'POST', body: JSON.stringify(config) }),
  status: (id: string) => apiFetch<LabRun>(`${base}/runs/${id}`),
  results: (id: string) => apiFetch<LabRun>(`${base}/runs/${id}/results`),
  cancel: (id: string) => apiFetch(`${base}/runs/${id}/cancel`, { method: 'POST' }),
  decisions: (id: string, offset: number, filter = 'all', trajectory = 'all') => apiFetch<{ total: number; sampledTotal?: number; rows: Decision[] }>(`${base}/runs/${id}/decisions?${new URLSearchParams({ offset: String(offset), filter, trajectory })}`),
};

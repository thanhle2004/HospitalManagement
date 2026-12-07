import { z } from 'zod';
import { createZodDto } from 'nestjs-zod';
import { ProcessingProfileSchema, WorkflowDependencySchema } from '../benchmark/benchmark.dto';

export const POLICY_IDS = ['INITIAL_PPO', 'CANDIDATE_PPO', 'CANDIDATE_VALUE', 'RESIDUAL_WORKLOAD_ETA', 'PROJECTED_WORKLOAD', 'CONDITIONAL_RR_SYSTEM', 'LOOKAHEAD_2', 'LOOKAHEAD_3'] as const;
export type LabPolicyId = typeof POLICY_IDS[number];
// Dedicated demonstration namespace: disjoint from all historical and reserved manifests.
export const LabConfigSchema = z.object({
  policyId: z.enum(POLICY_IDS), baseline: z.literal('SYSTEM').default('SYSTEM'),
  patientCount: z.number().int().min(1).max(200),
  seed: z.number().int().min(90_000_000).max(99_999_999),
  workflow: WorkflowDependencySchema, processingProfile: ProcessingProfileSchema,
  roomAllocation: z.enum(['BALANCED', 'UNEVEN']).default('BALANCED'),
}).strict();
export type LabConfig = z.infer<typeof LabConfigSchema>;
export class StartLabDto extends createZodDto(LabConfigSchema) {}
export const LAB_VERSION = 'ui-ai-1/v1';
export const METRIC_VERSION = 'benchmark-physical-queue-v1';
export const MAX_LOGS = 200;
export const RUN_TIMEOUT_MS = 180_000;

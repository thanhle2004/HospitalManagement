import { resolve } from 'node:path';
export const ROOT = resolve(__dirname, '../../../../..');
export const OUTPUT = resolve(ROOT, 'docs/benchmark-results/prearrival-routing-development');
export const QUALIFICATION = resolve(ROOT, 'docs/benchmark-results/prearrival-routing-qualification');
export const CONFIG = {
  version: 'prearrival-routing-development-v1', stage: 'DEVELOPMENT_ONLY', patientCount: 100, stepsPerVisit: 5,
  seeds: Array.from({ length: 10 }, (_, i) => 1832000001 + i),
  profiles: ['HOMOGENEOUS', 'HETEROGENEOUS'] as const,
  workflows: ['INDEPENDENT', 'SEQUENTIAL', 'PARTIAL'] as const,
  intervals: [10, 150, 450, 600], delays: ['S0', 'S1', 'S3'] as const,
  algorithms: ['SYSTEM', 'SHORTEST_QUEUE', 'ROUND_ROBIN', 'LEAST_UTILISED', 'RANDOM'] as const,
  immediateArms: ['A_READY', 'A_FIFO'] as const, delayedArms: ['B_PREARRIVAL', 'C_NO_COMMITMENTS'] as const,
  expectedRuns: 6720, holdoutAllowed: false, priorMeasuredCpuSeconds: 45.719,
  // Conservatively reserve unmetered preparation/startup/audit work from qualification, rather than claiming zero.
  unmeteredPriorCpuReserveSeconds: 600, cpuSecondsCap: 8 * 3600, rssBytesCap: 2 * 1024 ** 3, artifactBytesCap: 5 * 1024 ** 3,
  reportingCpuReserveSeconds: 600, bootstrapSeed: 1832900001, bootstrapReplicates: 10000,
  primaryHolmFamily: 3, simultaneousPrimaryConfidence: 1 - .05 / 3, safetyFamily: 365,
  safety: [
    { metric: 'meanPhysicalWaitSeconds', relative: .02, absolute: 30 },
    { metric: 'p95PhysicalWaitSeconds', relative: .05, absolute: 60 },
    { metric: 'meanLosSeconds', relative: .02, absolute: 60 },
    { metric: 'p95LosSeconds', relative: .05, absolute: 120 },
    { metric: 'meanReadyToServiceSeconds', relative: .02, absolute: 60 },
  ],
  pooledSafety: [
    { metric: 'p95PhysicalWaitSeconds', relative: .02, absolute: 0 },
    { metric: 'meanLosSeconds', relative: .02, absolute: 0 },
    { metric: 'p95LosSeconds', relative: .02, absolute: 0 },
    { metric: 'p95LosSeconds', relative: 0, absolute: 60 },
    { metric: 'meanReadyToServiceSeconds', relative: .02, absolute: 60 },
  ],
  nomineePriority: ['ROUND_ROBIN', 'SHORTEST_QUEUE'],
  nominationPooled: { meanPhysicalWaitPctMaximum: -2, p95PhysicalWaitPctMaximum: 2, meanLosPctMaximum: 2 },
  primary: [
    { id: 'H1', arm: 'B_PREARRIVAL', profile: 'HETEROGENEOUS', workflows: ['INDEPENDENT', 'PARTIAL'], delays: ['S1', 'S3'], cells: 16,
      metric: 'meanPhysicalWaitSeconds', alternative: 'SHORTEST_QUEUE', comparator: 'SYSTEM', positiveFavors: 'SYSTEM' },
    { id: 'H2', arm: 'B_PREARRIVAL', profile: 'HOMOGENEOUS', workflows: ['SEQUENTIAL'], delays: ['S1', 'S3'], cells: 8,
      metric: 'meanPhysicalWaitSeconds', alternative: 'SYSTEM', comparator: 'ROUND_ROBIN', positiveFavors: 'ROUND_ROBIN' },
    { id: 'H3', profile: 'ALL', workflows: ['INDEPENDENT', 'SEQUENTIAL', 'PARTIAL'], delays: ['S1', 'S3'], cells: 48,
      metric: 'meanReadyToServiceSeconds', alternative: 'C_NO_COMMITMENTS', comparator: 'B_PREARRIVAL', positiveFavors: 'COMMITMENT_ACCOUNTING' },
  ],
  analysis: 'paired t with sample SD; Holm across H1-H3; seed-cluster percentile bootstrap sensitivity; all other efficacy comparisons exploratory',
  analysisAmbiguityRule: 'Prespecified paired-t inference remains authoritative; bootstrap sign disagreement or any leave-one-seed sign reversal is flagged INCONCLUSIVE, not used to choose a favorable method.',
  selectionTimingScreen: { p95MsMaximum: 50, maxMsMaximum: 100, zeroInvalidActions: true, zeroFallbacks: true },
};

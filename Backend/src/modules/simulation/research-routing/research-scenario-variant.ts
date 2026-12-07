import { createHash } from 'node:crypto';
import { BenchmarkScenario } from '../benchmark/benchmark.types';

export interface ResearchScenarioVariant {
  id: string;
  roomsPerService?: number;
  serviceRoomCounts?: Record<string, number>;
  durationMultipliers?: Record<string, number>;
  arrivalIntervalMs?: number;
}

/** Deterministic research-only transformation of an already materialized scenario. */
export function applyResearchScenarioVariant(
  source: BenchmarkScenario,
  variant?: ResearchScenarioVariant,
): BenchmarkScenario {
  if (!variant) return source;
  const scenario = structuredClone(source);
  for (const step of scenario.steps) {
    const multiplier = variant.durationMultipliers?.[step.id] ?? 1;
    if (!(multiplier > 0)) throw new Error(`Invalid duration multiplier for ${step.id}`);
    step.expectedAverageProcessTimeSeconds *= multiplier;
    const count = variant.serviceRoomCounts?.[step.id] ?? variant.roomsPerService ?? step.rooms.length;
    if (!Number.isInteger(count) || count < 1) throw new Error(`Invalid room count for ${step.id}`);
    const suffix = step.id.replace('SERVICE_', '');
    step.rooms = Array.from({ length: count }, (_, index) => `ROOM_${suffix}_${index + 1}`);
  }
  scenario.rooms = scenario.steps.flatMap((step, serviceIndex) =>
    step.rooms.map((id, roomIndex) => ({
      id,
      serviceId: step.id,
      sortOrder: serviceIndex * 100 + roomIndex + 1,
      expectedAverageProcessTimeSeconds: step.expectedAverageProcessTimeSeconds,
    })),
  );
  scenario.patients.forEach((patient, patientIndex) => {
    if (variant.arrivalIntervalMs !== undefined) {
      if (!(variant.arrivalIntervalMs > 0)) throw new Error('Arrival interval must be positive');
      patient.arrivalTimeMs = patientIndex * variant.arrivalIntervalMs;
    }
    for (const step of scenario.steps) {
      const multiplier = variant.durationMultipliers?.[step.id] ?? 1;
      patient.serviceDurationsMs[step.id] = Math.round(patient.serviceDurationsMs[step.id] * multiplier);
    }
  });
  scenario.scenarioId = `RSCN-${createHash('sha256').update(JSON.stringify({ variant, scenario })).digest('hex').slice(0, 12).toUpperCase()}`;
  return scenario;
}

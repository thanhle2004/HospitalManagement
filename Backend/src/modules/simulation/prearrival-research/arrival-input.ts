import { createHash } from 'node:crypto';
import { BenchmarkConfig } from '../benchmark/benchmark.types';
import { Delay, Input, makeInput } from './simulator';

/** PA-4 research-only input intervention. Existing generator and simulator stay unchanged. */
export function makeArrivalInput(config: BenchmarkConfig & { arrivalIntervalSeconds?: number }, delay: Delay): Input & { arrivalIntervalSeconds: number } {
  const interval = config.arrivalIntervalSeconds ?? 10;
  if (!Number.isFinite(interval) || interval <= 0 || !Number.isSafeInteger(interval * 1000)) throw new Error('Arrival interval must be positive, finite, and representable in milliseconds');
  const input = makeInput(config, delay);
  if (interval !== 10) {
    input.scenario.patients = input.scenario.patients.map((p, index) => ({ ...p, arrivalTimeMs: index * interval * 1000 }));
    const { scenarioId: _oldId, ...materialized } = input.scenario;
    const digest = createHash('sha256').update(JSON.stringify(materialized)).digest('hex');
    input.scenario.scenarioId = `SCN-${digest.slice(0, 12).toUpperCase()}`;
    input.fingerprint = createHash('sha256').update(JSON.stringify({ scenario: input.scenario, delay, delaysMs: input.delaysMs })).digest('hex');
  }
  return { ...input, arrivalIntervalSeconds: interval };
}

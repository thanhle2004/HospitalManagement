import { QueueIntervalObservation } from './research-episode.controller';

export interface QueueAreaResult { horizonMs: number; areaPatientMs: number; areaPatientSeconds: number; observedDurationMs: number; fullHorizonObserved: boolean; }

export class QueueAreaMeasurement {
  private readonly areas = new Map<number, number>();
  private lastObservedMs: number;
  constructor(private readonly originMs: number, private readonly horizonsMs: readonly number[]) {
    if (!horizonsMs.length || horizonsMs.some((h) => !Number.isFinite(h) || h <= 0)) throw new Error('Queue-area horizons must be positive');
    for (const horizon of horizonsMs) this.areas.set(horizon, 0);
    this.lastObservedMs = originMs;
  }
  observe = ({ startMs, endMs, waitingCount }: QueueIntervalObservation): void => {
    if (endMs < startMs || waitingCount < 0 || !Number.isInteger(waitingCount)) throw new Error('Invalid queue interval');
    if (endMs > this.lastObservedMs) this.lastObservedMs = endMs;
    for (const horizon of this.horizonsMs) {
      const overlap = Math.max(0, Math.min(endMs, this.originMs + horizon) - Math.max(startMs, this.originMs));
      this.areas.set(horizon, this.areas.get(horizon)! + waitingCount * overlap);
    }
  };
  results(episodeEndMs: number): QueueAreaResult[] { return this.horizonsMs.map((horizonMs) => {
    const observedDurationMs = Math.max(0, Math.min(episodeEndMs, this.originMs + horizonMs) - this.originMs);
    const areaPatientMs = this.areas.get(horizonMs)!;
    return { horizonMs, areaPatientMs, areaPatientSeconds: areaPatientMs / 1000, observedDurationMs, fullHorizonObserved: observedDurationMs === horizonMs };
  }); }
}

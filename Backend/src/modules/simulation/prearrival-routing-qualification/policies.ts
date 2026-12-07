import { RoutingCandidate, RoutingStrategy } from '../../routing/strategies/routing-strategy.interface';
import { createBenchmarkStrategy } from '../benchmark/benchmark-strategy.factory';
import { BenchmarkAlgorithm } from '../benchmark/benchmark.types';
import { SeededRng } from '../engine/rng';

export const ALGORITHMS: BenchmarkAlgorithm[] = ['SYSTEM', 'SHORTEST_QUEUE', 'ROUND_ROBIN', 'LEAST_UTILISED', 'RANDOM'];
export const ARMS = ['A_READY', 'A_FIFO', 'B_PREARRIVAL', 'C_NO_COMMITMENTS'] as const;
export type Arm = typeof ARMS[number];
export interface ObservedStep { index: number; displayOrder: number; }
export interface ObservedRoom { index: number; serviceIndex: number; sortOrder: number; expectedSeconds: number; pre: number; queue: number; active: number; }

/** One adapter per episode. No input samples, schedules, patient IDs or future state. */
export class PolicyAdapter {
  private readonly strategy: RoutingStrategy;
  private readonly rng: SeededRng;
  constructor(readonly algorithm: BenchmarkAlgorithm, readonly arm: Arm, seed: number) {
    if (!ALGORITHMS.includes(algorithm) || !ARMS.includes(arm)) throw new Error('Unknown policy/arm');
    if (arm === 'C_NO_COMMITMENTS' && algorithm !== 'SYSTEM') throw new Error('C is a SYSTEM-only intervention');
    this.strategy = createBenchmarkStrategy(algorithm);
    this.rng = new SeededRng(seed);
  }
  candidates(steps: ObservedStep[], rooms: ObservedRoom[]): RoutingCandidate[] {
    return steps.flatMap(s => rooms.filter(r => r.serviceIndex === s.index).map(r => {
      const waitingCount = r.queue + (this.algorithm === 'SYSTEM' && this.arm === 'B_PREARRIVAL' ? r.pre : 0);
      return { visitStepId: s.index + 1, visitStepDisplayOrder: s.displayOrder,
        room: { id: r.index + 1, roomNumber: `R${r.index}`, sortOrder: r.sortOrder },
        inServiceCount: r.active, waitingCount, effectiveAverageProcessTimeSeconds: r.expectedSeconds,
        estimatedWaitingSeconds: (waitingCount + r.active) * r.expectedSeconds };
    }));
  }
  select(steps: ObservedStep[], rooms: ObservedRoom[]) {
    const candidates = this.candidates(steps, rooms);
    if (!candidates.length) throw new Error('No valid action');
    // Stable service IDs mirror the historical controller. They are mapped back to the active visit by the caller.
    const chosen = this.strategy.select(candidates, { random: () => this.rng.float(`routing:${this.algorithm}`) });
    if (!candidates.some(c => c.visitStepId === chosen.selectedVisitStepId && c.room.id === chosen.selectedRoomId)) throw new Error('Invalid action');
    return { step: chosen.selectedVisitStepId - 1, room: chosen.selectedRoomId - 1, candidates };
  }
}

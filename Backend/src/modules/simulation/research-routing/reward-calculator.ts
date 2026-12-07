export interface RewardConfig { waitingTimeScale: number; invalidActionPenalty: number; deadlockPenalty: number; }
export const DEFAULT_REWARD_CONFIG: RewardConfig = { waitingTimeScale: 1 / 1000, invalidActionPenalty: -100, deadlockPenalty: -100 };

export class WaitingTimeRewardCalculator {
  constructor(private readonly config: RewardConfig = DEFAULT_REWARD_CONFIG) {}
  transition(accumulatedQueueWaitingMs: number): number {
    return -accumulatedQueueWaitingMs * this.config.waitingTimeScale;
  }
  invalidAction(): number { return this.config.invalidActionPenalty; }
  deadlock(): number { return this.config.deadlockPenalty; }
}

export interface ReplayBudgetDesign { scenarios: number; snapshotsPerScenario: number; maximumAlternativesPerSnapshot: number; baselineBranchesPerSnapshot: number; parityBranchesPerSnapshot: number; }
export interface ReplayAttemptAccounting { attempted: number; completed: number; failed: number; stopRequired: boolean; }
export function maximumBranchesPerSnapshot(design: ReplayBudgetDesign): number { return design.baselineBranchesPerSnapshot + design.parityBranchesPerSnapshot + design.maximumAlternativesPerSnapshot; }
export function maximumReplayBranches(design: ReplayBudgetDesign): number { return design.scenarios * design.snapshotsPerScenario * maximumBranchesPerSnapshot(design); }
export function actualBranchesForSnapshot(candidateIndices: readonly number[], systemIndex: number, maximumAlternatives: number): number {
  const alternatives = [...new Set(candidateIndices)].filter((index) => index !== systemIndex).slice(0, maximumAlternatives);
  return 2 + alternatives.length;
}
export function requiredResumeCapacity(committedBranches: number, remainingScenarios: number, design: ReplayBudgetDesign): number {
  return committedBranches + remainingScenarios * design.snapshotsPerScenario * maximumBranchesPerSnapshot(design);
}
export function accountReplayAttempt(value: ReplayAttemptAccounting, succeeded: boolean): ReplayAttemptAccounting {
  return { attempted: value.attempted + 1, completed: value.completed + (succeeded ? 1 : 0), failed: value.failed + (succeeded ? 0 : 1), stopRequired: value.stopRequired || !succeeded };
}

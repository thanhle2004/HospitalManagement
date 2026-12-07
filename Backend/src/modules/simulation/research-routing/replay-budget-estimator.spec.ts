import { accountReplayAttempt, actualBranchesForSnapshot, maximumReplayBranches, requiredResumeCapacity } from './replay-budget-estimator';
const design={scenarios:48,snapshotsPerScenario:4,maximumAlternativesPerSnapshot:3,baselineBranchesPerSnapshot:1,parityBranchesPerSnapshot:1};
describe('replay budget preflight',()=>{
  it('counts zero alternatives plus baseline and duplicate parity',()=>expect(actualBranchesForSnapshot([4],4,3)).toBe(2));
  it('counts the maximum alternatives',()=>expect(actualBranchesForSnapshot([4,1,2,3],4,3)).toBe(5));
  it('deduplicates candidates and SYSTEM',()=>expect(actualBranchesForSnapshot([4,4,1,1,2],4,3)).toBe(4));
  it('stops and accounts for a failed replay without granting a retry',()=>expect(accountReplayAttempt({attempted:2,completed:2,failed:0,stopRequired:false},false)).toEqual({attempted:3,completed:2,failed:1,stopRequired:true}));
  it('accounts conservatively on resume',()=>expect(requiredResumeCapacity(400,28,design)).toBe(960));
  it('accepts the exact budget boundary',()=>expect(requiredResumeCapacity(400,28,design)).toBe(maximumReplayBranches(design)));
  it('derives the strict worst case including parity branches',()=>expect(maximumReplayBranches(design)).toBe(960));
});

import { decisionPage, DecisionQuerySchema } from './decision-page';
const rows = [
  { trajectory: 'SYSTEM', agrees: true, maskValid: true, index: 0 },
  { trajectory: 'INITIAL_PPO', agrees: true, maskValid: true, index: 1 },
  { trajectory: 'INITIAL_PPO', agrees: false, maskValid: true, index: 2 },
  { trajectory: 'INITIAL_PPO', agrees: false, maskValid: false, index: 3 },
];
describe('Decision Explorer state provenance and filters', () => {
  it('does not count actual SYSTEM self-agreement as AI/SYSTEM common-state agreement', () => {
    expect(decisionPage(rows, DecisionQuerySchema.parse({ filter: 'agreement' })).rows.map(row => row.index)).toEqual([1]);
  });
  it('filters disagreements and invalid actions before paginating', () => {
    expect(decisionPage(rows, DecisionQuerySchema.parse({ filter: 'disagreement' })).total).toBe(2);
    expect(decisionPage(rows, DecisionQuerySchema.parse({ filter: 'invalid' })).rows[0].index).toBe(3);
    expect(decisionPage(rows, DecisionQuerySchema.parse({ trajectory: 'system' })).total).toBe(1);
    expect(decisionPage(rows, DecisionQuerySchema.parse({ offset: 1, trajectory: 'research' })).rows.map(row => row.index)).toEqual([2, 3]);
  });
  it('bounds pages and validates filters', () => {
    expect(decisionPage(Array.from({ length: 200 }, () => rows[1]), DecisionQuerySchema.parse({})).rows).toHaveLength(20);
    expect(DecisionQuerySchema.safeParse({ filter: 'oracle' }).success).toBe(false);
    expect(DecisionQuerySchema.safeParse({ offset: -1 }).success).toBe(false);
  });
});

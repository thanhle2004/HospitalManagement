import { z } from 'zod';

export const DecisionQuerySchema = z.object({
  offset: z.coerce.number().int().min(0).max(200).default(0),
  filter: z.enum(['all', 'agreement', 'disagreement', 'invalid', 'fallback', 'missing']).default('all'),
  trajectory: z.enum(['all', 'research', 'system']).default('all'),
});
export function decisionPage(rows: any[], query: z.infer<typeof DecisionQuerySchema>) {
  const selected = rows.filter(row =>
    (query.trajectory === 'all' || (query.trajectory === 'system' ? row.trajectory === 'SYSTEM' : row.trajectory !== 'SYSTEM')) &&
    (query.filter === 'all' || (query.filter === 'invalid' ? row.maskValid === false : query.filter === 'missing' ? !row.diagnostics || !row.systemOnCurrentState || typeof row.agrees !== 'boolean' : query.filter === 'fallback' ? row.diagnostics?.explicitFallback === true : row.trajectory !== 'SYSTEM' && typeof row.agrees === 'boolean' && (query.filter === 'agreement' ? row.agrees : !row.agrees))),
  );
  return { total: selected.length, sampledTotal: rows.length, offset: query.offset, rows: selected.slice(query.offset, query.offset + 20) };
}

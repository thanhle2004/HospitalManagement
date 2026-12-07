import { strict as assert } from 'node:assert';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { OUTPUT, sha, save, verifyProtected } from './prepare';
import { replay } from './replay';
import { diagnostics } from './diagnostics';

// Read/reconstruct saved qualification traces only. This entry point cannot invoke simulate().
const validation = JSON.parse(readFileSync(resolve(OUTPUT, 'pilot-validation.json'), 'utf8'));
const paths = readdirSync(resolve(OUTPUT, 'pilot-traces')).sort();
assert.equal(paths.length, 24);
const summary = paths.map(name => {
  const bytes = readFileSync(resolve(OUTPUT, 'pilot-traces', name));
  const [pair, side] = name.replace('.json.gz', '').split('-');
  const reference = validation.evidence.find((x: { pair: number; side: string }) => x.pair === Number(pair) && x.side === side);
  assert(reference); assert.equal(sha(bytes), reference.traceSha256);
  const { input, result } = JSON.parse(gunzipSync(bytes).toString('utf8'));
  return { file: name, verification: replay(input, result), diagnostics: diagnostics(input, result) };
});
save('archive-reverification.json', { checkedTraces: summary.length, newSimulations: 0, developmentRuns: 0, holdoutInputs: 0, holdoutRuns: 0, summary,
  protected: verifyProtected() });
console.log('Verified 24 archived traces; no new simulations');

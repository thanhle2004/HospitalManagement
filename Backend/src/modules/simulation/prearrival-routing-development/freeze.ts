/** Freeze only after separately authorized numerical requalification, without broadening the correction. */
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ROOT, OUTPUT } from './protocol';
import { createLock, read, save, sha } from './integrity';

try {
  const correction=read(resolve(OUTPUT,'reference-correction.json'));
  const original=readFileSync(resolve(OUTPUT,'analyze-before-reference-correction.py.txt'),'utf8');
  const current=readFileSync(resolve(__dirname,'analyze.py'),'utf8');
  assert.equal(current,original.replaceAll('2.2621571627409915','2.2621571627982055'));
  assert.equal(sha(current),correction.afterSha256);
  const before=read(resolve(OUTPUT,'preflight-stop-manifest.json'));
  for(const f of before.files) if(!f.path.endsWith('/analyze.py')) assert.equal(sha(readFileSync(resolve(ROOT,f.path))),f.sha256,'Unexpected change to existing development source');
  for(const name of ['statistics-self-check.json','independent-statistical-requalification.json','resumption-preflight.json']) assert.equal(read(resolve(OUTPUT,name)).status,'PASS');
  assert.equal(read(resolve(OUTPUT,'resumption-preflight.json')).originalFailurePreserved,true);
  createLock();
  save('freeze-evidence.json',{status:'PASS',date:'2026-11-02',sourceLockSha256:sha(readFileSync(resolve(OUTPUT,'lock.json'))),
    correctionScope:'Only two occurrences of the same inaccurate critical-value reference in existing analysis; formulas/methods/protocol unchanged. New files add independent qualification and gating.',
    evidence:['reference-correction.json','numerical-reference-provenance.json','statistics-self-check.json','independent-statistical-requalification.json','resumption-preflight.json','preflight-stop-manifest.json'].map(name=>({name,sha256:sha(readFileSync(resolve(OUTPUT,name)))})),
    developmentRunsAtFreeze:0,holdoutInputs:0,holdoutOutcomes:0});
  console.log('PASS: independently verified correction scope and frozen source/config/statistics evidence');
} catch(error) { save('STOP-freeze-failure.json',{status:'STOP',error:String(error),developmentRuns:0,holdoutRuns:0}); console.error(error); process.exitCode=1; }

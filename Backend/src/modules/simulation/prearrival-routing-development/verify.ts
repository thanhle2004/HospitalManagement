import { strict as assert } from 'node:assert';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { replay } from '../prearrival-routing-qualification/replay';
import { deterministic, hash } from '../prearrival-routing-qualification/simulator';
import { CONFIG, OUTPUT } from './protocol';
import { read, save, sha, verifyLock, verifyProtected } from './integrity';

const start = Date.now();
try {
  const lock=verifyLock(), execution=read(resolve(OUTPUT,'execution-summary.json'));
  assert.equal(execution.completedRuns,6720); assert.equal(execution.status,'PASS');
  const contents=readFileSync(resolve(OUTPUT,'run-index.jsonl'));
  assert.equal(sha(contents),execution.runIndexSha256);
  const rows=contents.toString('utf8').trim().split('\n').map(s=>JSON.parse(s));
  const ledgerBytes=readFileSync(resolve(OUTPUT,'run-ledger.jsonl')); assert.equal(sha(ledgerBytes),execution.ledgerSha256);
  const ledger=ledgerBytes.toString('utf8').trim().split('\n').map(s=>JSON.parse(s));
  assert.equal(ledger.length,13440); assert.equal(new Set(rows.map(r=>r.id)).size,6720);
  assert.equal(readdirSync(resolve(OUTPUT,'traces')).length,6720);
  let events=0,steps=0,visits=0;
  for(let i=0;i<rows.length;i++) {
    const r=rows[i]; assert.equal(ledger[2*i].status,'STARTED'); assert.equal(ledger[2*i+1].status,'COMPLETED');
    assert.equal(ledger[2*i].id,r.id); assert.equal(ledger[2*i+1].id,r.id);
    assert(CONFIG.seeds.includes(r.seed));
    const bytes=readFileSync(resolve(OUTPUT,r.tracePath)); assert.equal(sha(bytes),r.traceSha256); assert.equal(ledger[2*i+1].traceSha256,r.traceSha256);
    const {input,result}=JSON.parse(gunzipSync(bytes).toString('utf8'));
    assert.equal(input.scenario.seed,r.seed); assert.equal(hash(input),r.inputHash); assert.equal(hash(deterministic(result)),r.deterministicHash);
    assert.deepEqual(result.metrics,r.metrics);
    const verified=replay(input,result); visits+=verified.completeVisits; steps+=verified.serviceRecords; events+=verified.checkedEvents;
    if(i%168===0) {
      const cpu=process.cpuUsage();
      const cumulative=CONFIG.priorMeasuredCpuSeconds+CONFIG.unmeteredPriorCpuReserveSeconds+lock.lockPreparationCpuSeconds+execution.cpuSecondsIncludingStartup+(cpu.user+cpu.system)/1e6;
      assert(cumulative+CONFIG.reportingCpuReserveSeconds<CONFIG.cpuSecondsCap,'STOP: verification CPU cap');
      assert(process.resourceUsage().maxRSS*1024<CONFIG.rssBytesCap,'STOP: verification RSS cap');
    }
  }
  const protectedAfter=verifyProtected(); verifyLock(); const cpu=process.cpuUsage();
  save('archive-verification.json',{status:'PASS',tracesChecked:rows.length,eventsChecked:events,completeVisits:visits,serviceRecords:steps,
    ledgerStarts:6720,ledgerCompletions:6720,deterministicHashesMatched:6720,sourceLockMatched:true,protectedAfter,newSimulations:0,
    cpuSecondsIncludingStartup:(cpu.user+cpu.system)/1e6,wallSeconds:(Date.now()-start)/1000,peakRssBytes:process.resourceUsage().maxRSS*1024,
    holdoutInputsGenerated:0,holdoutRuns:0});
  console.log('PASS: independently replayed all 6720 saved development traces');
} catch(error) { save('STOP-verification-failure.json',{status:'STOP',error:String(error),stack:error instanceof Error?error.stack:null,holdoutRuns:0}); console.error(error); process.exitCode=1; }

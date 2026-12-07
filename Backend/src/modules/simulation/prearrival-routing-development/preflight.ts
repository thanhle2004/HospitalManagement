/** New qualification evidence only: replays saved qualification runs without any simulation. */
import { strict as assert } from 'node:assert';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { replay } from '../prearrival-routing-qualification/replay';
import { deterministic, Result } from '../prearrival-routing-qualification/simulator';
import { read, save, sha, verifyProtected } from './integrity';
import { OUTPUT, QUALIFICATION } from './protocol';

const begin=Date.now();
try {
  assert(!existsSync(resolve(OUTPUT,'run-index.jsonl')) && !existsSync(resolve(OUTPUT,'lock.json')));
  const stat=read(resolve(OUTPUT,'statistics-self-check.json')), independent=read(resolve(OUTPUT,'independent-statistical-requalification.json'));
  assert.equal(stat.status,'PASS'); assert.equal(independent.status,'PASS');
  const validation=read(resolve(QUALIFICATION,'pilot-validation.json'));
  const pairs=new Map<number,Result[]>(); let traces=0,steps=0;
  for(const name of readdirSync(resolve(QUALIFICATION,'pilot-traces')).sort()) {
    const bytes=readFileSync(resolve(QUALIFICATION,'pilot-traces',name));
    const [pair,side]=name.replace('.json.gz','').split('-');
    const evidence=validation.evidence.find((x:{pair:number;side:string})=>x.pair===Number(pair)&&x.side===side);
    assert(evidence); assert.equal(sha(bytes),evidence.traceSha256);
    const {input,result}=JSON.parse(gunzipSync(bytes).toString('utf8'));
    const check=replay(input,result); assert.equal(check.completeVisits,100); assert.equal(check.serviceRecords,500);
    traces++; steps+=check.serviceRecords;
    if(!pairs.has(Number(pair))) pairs.set(Number(pair),[]);
    pairs.get(Number(pair))!.push(result);
  }
  assert.equal(traces,24); assert.equal(pairs.size,12);
  for(const rr of pairs.values()) {
    assert.equal(rr.length,2);
    if(rr[0].arm===rr[1].arm) assert.deepEqual(deterministic(rr[0]),deterministic(rr[1]));
    else {
      const normalize=(r:Result)=>({...deterministic(r),arm:'NORMALIZED',events:r.events.filter(e=>!['QR_ISSUED','QR_CONSUMED'].includes(e.type)),rooms:r.rooms.map(x=>({...x,maxPre:0}))});
      assert.deepEqual(normalize(rr[0]),normalize(rr[1]));
    }
  }
  const protection=verifyProtected();
  const cpu=process.cpuUsage();
  save('resumption-preflight.json',{status:'PASS',tracesReplayed:traces,serviceRecords:steps,deterministicPairsMatched:pairs.size,protection,
    originalFailurePreserved:sha(readFileSync(resolve(OUTPUT,'original-failure/STOP-analysis-failure.json')))===sha(readFileSync(resolve(OUTPUT,'STOP-analysis-failure.json'))),
    statisticalEvidence:[ 'statistics-self-check.json','independent-statistical-requalification.json','reference-correction.json' ].map(name=>({name,sha256:sha(readFileSync(resolve(OUTPUT,name)))})),
    cpuSecondsIncludingStartup:(cpu.user+cpu.system)/1e6,wallSeconds:(Date.now()-begin)/1000,peakRssBytes:process.resourceUsage().maxRSS*1024,
    newSimulationRuns:0,developmentRuns:0,holdoutInputs:0,holdoutOutcomes:0});
  console.log('PASS: numerical qualification, 24 archived replays, 12 deterministic pairs and all protected hashes');
} catch(error) { save('STOP-resumption-preflight.json',{status:'STOP',error:String(error),stack:error instanceof Error?error.stack:null,developmentRuns:0,holdoutRuns:0}); console.error(error); process.exitCode=1; }

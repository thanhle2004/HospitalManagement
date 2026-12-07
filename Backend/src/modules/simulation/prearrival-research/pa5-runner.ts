/** PA-5 orchestration only: unchanged simulator, inputs and selectors are imported. */
import { strict as assert } from 'node:assert';
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync, appendFileSync } from 'node:fs';
import { resolve, relative } from 'node:path';
import { createHash } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';
import { makeArrivalInput } from './arrival-input';
import { simulate, POLICIES, Delay } from './simulator';
const root=resolve(__dirname,'../../../../..');const out=resolve(root,'docs/benchmark-results/prearrival-research-pa5');
const load=(p:string)=>JSON.parse(p.endsWith('.gz')?gunzipSync(readFileSync(p)).toString():readFileSync(p,'utf8').replace(/^\uFEFF/,''));
const hash=(p:string)=>createHash('sha256').update(readFileSync(p)).digest('hex');
const rel=(p:string)=>relative(root,p).replace(/\\/g,'/');
function save(name:string,value:unknown,zip=false){const p=resolve(out,name);mkdirSync(resolve(p,'..'),{recursive:true});writeFileSync(p+'.tmp',zip?gzipSync(JSON.stringify(value)):JSON.stringify(value,null,2)+'\n');renameSync(p+'.tmp',p);}
const cfg=load(resolve(out,'experiment-config.json'));const registry=load(resolve(out,'seed-registry.json'));
const configHash=hash(resolve(out,'experiment-config.json'));
const sourcePaths=['pa5-runner.ts','arrival-input.ts','simulator.ts'].map(p=>resolve(__dirname,p)).concat([resolve(__dirname,'../engine/rng.ts'),resolve(__dirname,'../benchmark/benchmark-scenario.generator.ts'),resolve(__dirname,'../../routing/strategies/min-estimated-waiting-time.strategy.ts')]);
function assertExecutionLock(){
 const state={configHash,preregistrationHash:hash(resolve(out,'preregistration.md')),seedRegistryHash:hash(resolve(out,'seed-registry.json')),sources:sourcePaths.map(p=>({path:rel(p),sha256:hash(p)}))};
 const path=resolve(out,'validation/execution-lock.json');if(existsSync(path))assert.deepEqual(load(path),state,'Execution source/config drift');else save('validation/execution-lock.json',state);
}
function holdoutGate(){
 const lock=load(resolve(out,'lock-manifest.json'));assert.equal(lock.status,'LOCKED');
 for(const item of lock.files)assert.equal(hash(resolve(root,item.path)),item.sha256,'Holdout lock changed: '+item.path);
 assert.equal(load(resolve(out,'exploratory/validation/statistics.json')).status,'PASS');
}
function testInputs(){
 assert.equal(load(resolve(out,'validation/audit.json')).status,'PASS');assertExecutionLock();let checked=0;
 const seed=registry.validation.seeds[0];
 for(const workflow of cfg.workflows)for(const processingProfile of cfg.profiles)for(const delay of cfg.delays){
  const base=makeArrivalInput({patientCount:100,workflow,processingProfile,seed,arrivalIntervalSeconds:150},delay);
  for(const interval of cfg.intervals){
   const input=makeArrivalInput({patientCount:100,workflow,processingProfile,seed,arrivalIntervalSeconds:interval},delay);
   assert.deepEqual(input.delaysMs,base.delaysMs);assert.deepEqual(input.scenario.steps,base.scenario.steps);assert.deepEqual(input.scenario.rooms,base.scenario.rooms);
   input.scenario.patients.forEach((p,i)=>{assert.equal(p.arrivalTimeMs,i*interval*1000);assert.equal(p.id,base.scenario.patients[i].id);assert.deepEqual(p.serviceDurationsMs,base.scenario.patients[i].serviceDurationsMs);});checked++;
  }
 }
 save('validation/input-tests.json',{status:'PASS',intervalInputsChecked:checked,holdoutInputsGenerated:0,fixtureSeed:seed,exactCrossIntervalSamples:true});console.log('Input tests PASS');
}
function execute(stage:string,shard:number,shards:number){
 assert(['fixtures','exploratory','confirmatory'].includes(stage));assert(Number.isInteger(shard)&&shard>=0&&shard<shards);assertExecutionLock();
 assert.equal(load(resolve(out,'validation/input-tests.json')).status,'PASS');
 if(stage!=='fixtures')assert.equal(load(resolve(out,'fixtures/validation/events.json')).status,'PASS');
 if(stage==='confirmatory')holdoutGate();
 const seeds=registry[stage==='fixtures'?'validation':stage].seeds;const delays=stage==='fixtures'?['S3']:cfg.delays;
 let sequence=0,generated=0,reused=0;const rows:any[]=[];
 for(const interval of cfg.intervals)for(const workflow of cfg.workflows)for(const processingProfile of cfg.profiles)for(const delay of delays)for(const seed of seeds){
  if(sequence++%shards!==shard)continue;
  const id=`${interval}s-${workflow}-${processingProfile}-${delay}-${seed}`;
  const inp=makeArrivalInput({patientCount:100,workflow,processingProfile,seed,arrivalIntervalSeconds:interval},delay as Delay);const before=JSON.stringify(inp);
  const inputName=`${stage}/raw/inputs/${id}.json.gz`;const ip=resolve(out,inputName);
  if(existsSync(ip))assert.deepEqual(load(ip),inp);else save(inputName,inp,true);
  for(const policy of POLICIES){
   const name=`${stage}/raw/traces/${id}-${policy}.json.gz`;const path=resolve(out,name);let tr:any;
   if(existsSync(path)){tr=load(path);assert.equal(tr.fingerprint,inp.fingerprint);assert.equal(tr.configurationHash,configHash);assert.equal(tr.stage,stage);assert.equal(tr.policy,policy);assert.equal(tr.events.length,4700);reused++;}
   else {
    try {tr={...simulate(inp,policy),arrivalIntervalSeconds:interval,stage,configurationHash:configHash,researchVersion:cfg.version,researchSourceManifest:'validation/execution-lock.json'};assert.equal(JSON.stringify(inp),before);save(name,tr,true);generated++;}
    catch(error){mkdirSync(resolve(out,stage,'validation'),{recursive:true});appendFileSync(resolve(out,stage,'validation/failures.jsonl'),JSON.stringify({id,policy,shard,error:String(error),time:new Date().toISOString()})+'\n');throw error;}
   }
   const {events,records,decisions,...row}=tr;rows.push({...row,sourceInput:rel(ip),sourceTrace:rel(path)});
  }
  if(rows.length%60===0)console.log(`${stage} shard ${shard}: ${rows.length} indexed (${generated} generated, ${reused} reused)`);
 }
 save(`${stage}/raw/shard-${shard}.json`,rows);save(`${stage}/validation/execution-${shard}.json`,{shard,shards,runs:rows.length,generated,reused,node:process.version,endedAt:new Date().toISOString()});
 console.log(`${stage} shard ${shard} complete: ${rows.length}`);
}
function merge(stage:string){
 const workers=stage==='fixtures'?1:cfg.workers;const expected=stage==='fixtures'?48:stage==='exploratory'?1440:4320;
 const rows=Array.from({length:workers},(_,i)=>load(resolve(out,`${stage}/raw/shard-${i}.json`))).flat();assert.equal(rows.length,expected);
 const key=(r:any)=>[r.arrivalIntervalSeconds,r.workflow,r.processingProfile,r.delay,r.seed,r.policy].join('/');assert.equal(new Set(rows.map(key)).size,expected);rows.sort((a,b)=>key(a).localeCompare(key(b)));
 save(`${stage}/raw/run-index.json`,rows);save(`${stage}/validation/execution-summary.json`,{runs:rows.length,pairs:rows.length/2,cells:stage==='fixtures'?24:72,excludedValidationFixtures:stage==='fixtures',historicalRunsExecuted:0});
 console.log(`${stage} merged ${rows.length} unique runs`);
}
const mode=process.argv[2];if(mode==='test-inputs')testInputs();else if(mode==='merge')merge(process.argv[3]);else execute(mode,Number(process.argv[3]??0),Number(process.argv[4]??(mode==='fixtures'?1:4)));

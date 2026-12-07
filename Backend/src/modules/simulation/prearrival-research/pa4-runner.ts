import { strict as assert } from 'node:assert';
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync, appendFileSync } from 'node:fs';
import { resolve, relative } from 'node:path';
import { createHash } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';
import { makeArrivalInput } from './arrival-input';
import { simulate, POLICIES, Delay, Input } from './simulator';
import { BenchmarkConfig } from '../benchmark/benchmark.types';

const root = resolve(__dirname, '../../../../..');
const out = resolve(root, 'docs/benchmark-results/prearrival-research-pa4');
const historical = resolve(root, 'docs/benchmark-results/prearrival-research-v1');
const load = (p: string) => JSON.parse(p.endsWith('.gz') ? gunzipSync(readFileSync(p)).toString() : readFileSync(p, 'utf8').replace(/^\uFEFF/, ''));
const hash = (p: string) => createHash('sha256').update(readFileSync(p)).digest('hex');
const save = (name: string, data: unknown) => { const p=resolve(out,name);mkdirSync(resolve(p,'..'),{recursive:true});writeFileSync(p+'.tmp',JSON.stringify(data,null,2)+'\n');renameSync(p+'.tmp',p); };
const zipped = (name: string, data: unknown) => { const p=resolve(out,name);mkdirSync(resolve(p,'..'),{recursive:true});writeFileSync(p+'.tmp',gzipSync(JSON.stringify(data)));renameSync(p+'.tmp',p); };
const rel = (p: string) => relative(root,p).replace(/\\/g,'/');
const implementation = ['simulator.ts','arrival-input.ts','pa4-runner.ts'].map(f=>resolve(__dirname,f)).concat([
 resolve(__dirname,'../benchmark/benchmark-scenario.generator.ts'),resolve(__dirname,'../engine/rng.ts'),resolve(__dirname,'../../routing/strategies/min-estimated-waiting-time.strategy.ts')]);
function executionLock() {
 const lock={configSha256:hash(resolve(out,'experiment-config.json')),sources:implementation.map(p=>({path:rel(p),sha256:hash(p)}))};
 const p=resolve(out,'validation/execution-lock.json');if(existsSync(p))assert.deepEqual(load(p),lock,'Configuration/source drift; refuse mixed runs');else save('validation/execution-lock.json',lock);
 return lock;
}
function inputsTest() {
 assert.equal(load(resolve(out,'validation/audit.json')).status,'PASS');let checks=0;
 const rows=load(resolve(historical,'raw-runs.json')).filter((r:any)=>['S1','S2','S3'].includes(r.delay)&&r.policy===POLICIES[0]);assert.equal(rows.length,540);
 for(const r of rows) {
  const id=`${r.workflow}-${r.processingProfile}-${r.delay}-${r.seed}`;const old=load(resolve(historical,'inputs',id+'.json.gz'));
  for(const interval of [10,30,60]) {
   const fresh=makeArrivalInput({patientCount:100,workflow:r.workflow,processingProfile:r.processingProfile,seed:r.seed,...(interval===10?{}:{arrivalIntervalSeconds:interval})},r.delay);
   const {arrivalIntervalSeconds,...material}=fresh;assert.equal(arrivalIntervalSeconds,interval);
   if(interval===10)assert.deepEqual(material,old,'Default historical input mismatch');
   assert.deepEqual(fresh.delaysMs,old.delaysMs);assert.deepEqual(fresh.scenario.steps,old.scenario.steps);assert.deepEqual(fresh.scenario.rooms,old.scenario.rooms);
   fresh.scenario.patients.forEach((p,i)=>{assert.equal(p.id,old.scenario.patients[i].id);assert.equal(p.arrivalTimeMs,i*interval*1000);assert.deepEqual(p.serviceDurationsMs,old.scenario.patients[i].serviceDurationsMs);});checks++;
  }
 }
 for(const x of [0,-1,NaN,Infinity,.00001])assert.throws(()=>makeArrivalInput({patientCount:100,workflow:'INDEPENDENT',processingProfile:'HOMOGENEOUS',seed:20261001,arrivalIntervalSeconds:x},'S1'));
 const baseline=load(resolve(out,'validation/protected-before.json'));
 for(const p of implementation.filter(p=>!p.endsWith('arrival-input.ts')&&!p.endsWith('pa4-runner.ts')))assert.equal(hash(p),baseline.find((r:any)=>r.path===rel(p)).sha256);
 save('validation/input-parity.json',{status:'PASS',archivedFixtures:540,intervalInputsChecked:checks,patientServiceSampleChecks:checks*500,defaultInputsExactlyEqual:true,unchangedExecutionSourcesVerified:true,highSimulationRuns:0,invalidIntervalsRejected:5});
 console.log('Input parity PASS: all 540 historical fixtures, 1620 interval inputs; no High simulation');
}
function execute(preflight:boolean) {
 assert.equal(load(resolve(out,'validation/input-parity.json')).status,'PASS');executionLock();
 if(!preflight)assert.equal(load(resolve(out,'validation/preflight-events.json')).status,'PASS');
 const config=load(resolve(out,'experiment-config.json'));const rows:any[]=[];let generated=0,reused=0;
 for(const interval of [30,60])for(const workflow of config.workflows)for(const processingProfile of config.profiles)for(const delay of config.delays)for(const seed of config.seeds) {
  if(preflight && !(workflow==='INDEPENDENT'&&processingProfile==='HOMOGENEOUS'&&delay==='S1'&&seed===20261001))continue;
  const input=makeArrivalInput({patientCount:100,workflow,processingProfile,seed,arrivalIntervalSeconds:interval},delay as Delay);
  const id=`${interval}s-${workflow}-${processingProfile}-${delay}-${seed}`;const inputName=`raw/inputs/${id}.json.gz`;const inputPath=resolve(out,inputName);
  if(existsSync(inputPath))assert.deepEqual(load(inputPath),input);else zipped(inputName,input);
  for(const policy of POLICIES) {
   const name=`raw/traces/${id}-${policy}.json.gz`;const path=resolve(out,name);let result:ReturnType<typeof simulate>;
   if(existsSync(path)){result=load(path);assert.equal(result.fingerprint,input.fingerprint);assert.equal(result.policy,policy);assert.equal(result.metrics.completedVisits,100);assert.equal(result.events.length,4700);reused++;}
   else {
    try {result=simulate(input,policy);zipped(name,result);generated++;}
    catch(error){appendFileSync(resolve(out,'validation/failures.jsonl'),JSON.stringify({id,policy,error:String(error),time:new Date().toISOString()})+'\n');throw error;}
   }
   const {events,records,decisions,...row}=result;
   rows.push({...row,runId:`${id}-${policy}`,arrivalIntervalSeconds:interval,workloadLabel:interval===30?'Medium':'Low',sourceExperiment:'prearrival-research-pa4',sourceInput:rel(inputPath),sourceTrace:rel(path)});
  }
  if(rows.length%60===0)console.log(`PA-4 ${rows.length}/2160 indexed; generated ${generated}, reused ${reused}`);
 }
 assert.equal(rows.length,preflight?4:2160);assert.equal(new Set(rows.map(r=>r.runId)).size,rows.length);
 save('raw/new-runs.json',rows);save(preflight?'validation/preflight-execution.json':'validation/execution-summary.json',{mode:preflight?'preflight':'missing-only',completedNewBenchmarkRuns:rows.length,generatedThisInvocation:generated,reusedThisInvocation:reused,highRunsExecuted:0,node:process.version});
 console.log(`Complete: ${rows.length} valid new benchmark runs; ${generated} generated, ${reused} reused`);
}
const mode=process.argv[2];
if(mode==='test-inputs')inputsTest();else if(mode==='preflight')execute(true);else if(mode==='missing')execute(false);else throw new Error('Use test-inputs, preflight, or missing');

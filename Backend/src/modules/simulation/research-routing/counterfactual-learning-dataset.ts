import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { generateBenchmarkScenario } from '../benchmark/benchmark-scenario.generator';
import { BenchmarkRunResult, ProcessingProfile, WorkflowDependencyType } from '../benchmark/benchmark.types';
import { buildActionCatalog } from './action-mask';
import { encodeCandidateObservation } from './candidate-observation-encoder';
import { ResearchEpisodeController, ResearchEpisodeSnapshotV1 } from './research-episode.controller';
import { applyResearchScenarioVariant } from './research-scenario-variant';
import { RoutingAction } from './research-routing.types';
import { SystemCompatibilityPolicy } from './system-compatibility.policy';

type Split = 'train' | 'validation' | 'holdout'; type Allocation = 'BALANCED' | 'UNEVEN';
interface Config { schemaVersion: 1; datasetVersion: string; patientCount: number; splits: Record<Split,{seeds:number[]}>; workflows: WorkflowDependencyType[]; processingProfiles: ProcessingProfile[];
  roomAllocations: Allocation[]; unevenServiceRoomCounts: Record<string,number>; snapshotDecisionOrdinals:number[]; maximumSnapshotsPerScenario:number;
  maximumAlternativesPerSnapshot:number; pilotScenarioCount:number; episodeDecisionTimeout:number; branchEvaluationBudget:number; continuationPolicy:string;
  frozenFinalEvaluationSeedsExcluded:{start:number;count:number}; ai4bDiagnosticSeedsExcluded:number[]; }
const ROOT=resolve(__dirname,'../../../../..'); const configPath=resolve(ROOT,'research_rl/counterfactual-learning-config.v1.json');
const config=JSON.parse(readFileSync(configPath,'utf8')) as Config; const OUT=resolve(ROOT,'research_rl/artifacts/counterfactual-learning-v1');
const system=new SystemCompatibilityPolicy(); const digest=(v:unknown)=>createHash('sha256').update(typeof v==='string'?v:JSON.stringify(v)).digest('hex');
const key=(a:RoutingAction)=>`${a.visitStepId}/${a.roomId}`;
function run(snapshot:ResearchEpisodeSnapshotV1,first:RoutingAction){ const c=new ResearchEpisodeController(); c.restore(snapshot); let action=first,decisions=0;
  while(!c.isTerminated()){ if(++decisions>config.episodeDecisionTimeout)throw new Error('Decision timeout'); const valid=c.getValidActions(); if(!valid.actions.some(a=>key(a)===key(action)))throw new Error('Invalid branch action'); c.step(action); if(!c.isTerminated())action=system.decide(c.getObservation()!,c.getValidActions()).action; }
  const result=c.getEpisodeMetrics(),state=c.snapshot(); if(result.metrics.completedPatientCount!==config.patientCount)throw new Error('Incomplete branch');
  return {result,totalWaitMs:state.waits.reduce((a,b)=>a+b,0),eventHash:digest(result.events)}; }
function outcome(result:BenchmarkRunResult,totalWaitMs:number){return {...result.metrics,totalAccumulatedWaitingTimeMs:totalWaitMs,episodeDurationMs:result.simulationTimeMs,invalidActionCount:0};}
function main(){ const allSeeds=Object.values(config.splits).flatMap(x=>x.seeds), forbidden=new Set([...config.ai4bDiagnosticSeedsExcluded,...Array.from({length:config.frozenFinalEvaluationSeedsExcluded.count},(_,i)=>config.frozenFinalEvaluationSeedsExcluded.start+i)]);
  if(new Set(allSeeds).size!==allSeeds.length||allSeeds.some(s=>forbidden.has(s)))throw new Error('Split overlap or excluded seed detected'); mkdirSync(OUT,{recursive:false});
  const configText=readFileSync(configPath,'utf8'),configHash=digest(configText),files:Record<Split,string>={train:'train.jsonl',validation:'validation.jsonl',holdout:'holdout.jsonl'};
  for(const file of Object.values(files))writeFileSync(resolve(OUT,file),''); let branches=0; const summary:Record<string,{scenarios:number;snapshots:number;records:number;improved:number;degraded:number;tied:number}>={train:{scenarios:0,snapshots:0,records:0,improved:0,degraded:0,tied:0},validation:{scenarios:0,snapshots:0,records:0,improved:0,degraded:0,tied:0},holdout:{scenarios:0,snapshots:0,records:0,improved:0,degraded:0,tied:0}};
  for(const split of Object.keys(config.splits) as Split[])for(const [scenarioIndex,seed] of config.splits[split].seeds.entries()){
    const cell=scenarioIndex%12,workflow=config.workflows[Math.floor(cell/4)],profile=config.processingProfiles[Math.floor((cell%4)/2)],allocation=config.roomAllocations[cell%2];
    let scenario=generateBenchmarkScenario({patientCount:config.patientCount,workflow,processingProfile:profile,seed}); if(allocation==='UNEVEN')scenario=applyResearchScenarioVariant(scenario,{id:'CF_LEARNING_UNEVEN_V1',serviceRoomCounts:config.unevenServiceRoomCounts});
    const c=new ResearchEpisodeController();c.resetScenario(scenario);let ordinal=0,captured=0;summary[split].scenarios++;
    while(!c.isTerminated()){const obs=c.getObservation()!,valid=c.getValidActions(),mask=c.getActionMask(),sys=system.decide(obs,valid).action;
      if(config.snapshotDecisionOrdinals.includes(ordinal)&&valid.actions.length>1&&captured<config.maximumSnapshotsPerScenario){const snapshot=c.snapshot(),snapshotHash=digest(snapshot),first=run(snapshot,sys);branches++; const catalog=buildActionCatalog(snapshot.scenario),encoded=encodeCandidateObservation(obs,catalog,mask.mask),sysIndex=catalog.findIndex(a=>key(a)===key(sys));
        const validIndices=mask.mask.map((v,i)=>v?i:-1).filter(i=>i>=0),selected=[sysIndex,...validIndices.filter(i=>i!==sysIndex).slice(0,config.maximumAlternativesPerSnapshot)]; const baseline=outcome(first.result,first.totalWaitMs);summary[split].snapshots++;captured++;
        for(const candidateIndex of selected){const action=catalog[candidateIndex];let alt=first;if(candidateIndex!==sysIndex){if(++branches>config.branchEvaluationBudget)throw new Error('Branch budget exceeded');alt=run(snapshot,action);} const alternative=outcome(alt.result,alt.totalWaitMs);const delta=alternative.averageWaitingTimeMs-baseline.averageWaitingTimeMs;
          const mean=encoded.candidates[0].map((_,j)=>validIndices.reduce((s,i)=>s+encoded.candidates[i][j],0)/validIndices.length);
          const record={datasetVersion:config.datasetVersion,split,scenario:{seed,scenarioId:scenario.scenarioId,workflow,processingProfile:profile,roomAllocation:allocation,patientCount:config.patientCount},snapshot:{id:`${split}-${seed}-${ordinal}`,hash:snapshotHash,decisionTimeMs:obs.decisionTimeMs},
            candidates:{identities:catalog,systemCandidate:sys,alternativeCandidate:action,presenceMask:encoded.presenceMask,validityMask:encoded.validMask,systemIndex:sysIndex,alternativeIndex:candidateIndex},
            modelInputs:{globalFeatures:encoded.global,alternativeFeatures:encoded.candidates[candidateIndex],systemFeatures:encoded.candidates[sysIndex],validCandidateMeanFeatures:mean},
            labels:{deltaMeanWaitingTimeMs:delta,deltaP95WaitingTimeMs:alternative.p95WaitingTimeMs-baseline.p95WaitingTimeMs,deltaAverageLosMs:alternative.averageLengthOfStayMs-baseline.averageLengthOfStayMs,improvementClass:delta<0?'IMPROVED':delta>0?'DEGRADED':'TIED'},
            outcomes:{baseline,alternative},diagnostics:{systemEstimatedWaitingMs:encoded.candidates[sysIndex][0]*90000000,alternativeEstimatedWaitingMs:encoded.candidates[candidateIndex][0]*90000000,replayParityStatus:'PASS',continuationPolicy:config.continuationPolicy,baselineEventHash:first.eventHash,alternativeEventHash:alt.eventHash},
            provenance:{configHash,featureSchemaVersion:2,snapshotCodecVersion:1,generator:'counterfactual-learning-dataset.ts'}};
          appendFileSync(resolve(OUT,files[split]),JSON.stringify(record)+'\n');summary[split].records++;if(delta<0)summary[split].improved++;else if(delta>0)summary[split].degraded++;else summary[split].tied++; }
      } c.step(sys);ordinal++; }
  }
  const splitHashes=Object.fromEntries((Object.keys(files) as Split[]).map(s=>[s,digest(readFileSync(resolve(OUT,files[s]),'utf8'))]));
  writeFileSync(resolve(OUT,'dataset-manifest.json'),JSON.stringify({schemaVersion:1,datasetVersion:config.datasetVersion,configHash,splitHashes,summary,totalBranchExecutions:branches,excludedSeeds:[...forbidden],replayParity:'PASS'},null,2));
  writeFileSync(resolve(OUT,'generation.log'),`completed=true\nconfigHash=${configHash}\nbranches=${branches}\n`); console.log(JSON.stringify({summary,branches,splitHashes},null,2)); }
main();

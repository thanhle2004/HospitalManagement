import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { generateBenchmarkScenario } from '../benchmark/benchmark-scenario.generator';
import { runBenchmarkScenario, runBenchmarkScenarioWithResearchPolicy } from '../benchmark/benchmark-runner';
import { ProcessingProfile, WorkflowDependencyType } from '../benchmark/benchmark.types';
import { RandomValidPolicy } from './random-valid.policy';
import { applyResearchScenarioVariant } from './research-scenario-variant';

const root=resolve(__dirname,'../../../../..'),config=JSON.parse(readFileSync(resolve(root,'research_rl/counterfactual-learning-config.v1.json'),'utf8')) as {
  patientCount:number;closedLoopValidationSeeds:number[];splits:{holdout:{seeds:number[]}};workflows:WorkflowDependencyType[];processingProfiles:ProcessingProfile[];roomAllocations:Array<'BALANCED'|'UNEVEN'>;unevenServiceRoomCounts:Record<string,number>};
const rows=[];
for(const [evaluation,seeds] of [['CLOSED_LOOP_VALIDATION',config.closedLoopValidationSeeds],['RESEARCH_HOLDOUT',config.splits.holdout.seeds]] as const)for(const [index,seed] of seeds.entries()){
  const workflow=config.workflows[index%config.workflows.length],processingProfile=config.processingProfiles[index%config.processingProfiles.length],roomAllocation=config.roomAllocations[index%config.roomAllocations.length];
  let scenario=generateBenchmarkScenario({patientCount:config.patientCount,workflow,processingProfile,seed});if(roomAllocation==='UNEVEN')scenario=applyResearchScenarioVariant(scenario,{id:'CF_LEARNING_UNEVEN_V1',serviceRoomCounts:config.unevenServiceRoomCounts});
  for(const [policy,result] of [['SYSTEM',runBenchmarkScenario(scenario,'SYSTEM')],['RANDOM_VALID',runBenchmarkScenarioWithResearchPolicy(scenario,new RandomValidPolicy(seed))],['SHORTEST_QUEUE',runBenchmarkScenario(scenario,'SHORTEST_QUEUE')]] as const)
    rows.push({evaluation,seed,workflow,processingProfile,roomAllocation,policy,metrics:result.metrics,invalidActions:0});
}
writeFileSync(resolve(root,'research_rl/artifacts/counterfactual-learning-v1/closed-loop-baselines.json'),JSON.stringify(rows,null,2));console.log(`baseline rows=${rows.length}`);

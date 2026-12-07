import { RoundRobinStrategy } from '../../routing/strategies/round-robin.strategy';
import { RoutingCandidate } from '../../routing/strategies/routing-strategy.interface';
import { ResearchEpisodeSnapshotV1 } from './research-episode.controller';
import { RoutingAction, RoutingObservation, ValidActionSet } from './research-routing.types';
import { SystemCompatibilityPolicy } from './system-compatibility.policy';

export type HeuristicName = 'SYSTEM'|'ROUND_ROBIN'|'RESIDUAL_WORKLOAD_ETA'|'PROJECTED_WORKLOAD'|'CONDITIONAL_RR_SYSTEM';
export interface HeuristicDecision { action: RoutingAction; reason: string; scoreMs?: number; systemAction: RoutingAction; differsFromSystem: boolean; diagnostics?: Record<string, number|boolean>; }

/** E[D-elapsed | D>elapsed] for D~Uniform(0.8E,1.2E), in the same units as E. */
export function expectedUniformResidual(expected: number, elapsed: number): number {
  if (!Number.isFinite(expected)||expected<=0||!Number.isFinite(elapsed)||elapsed<0) throw new Error('Invalid observable residual inputs');
  const lower=.8*expected,upper=1.2*expected;
  if(elapsed<lower)return expected-elapsed;
  if(elapsed<upper)return (upper-elapsed)/2;
  return 0;
}
export function capacityAwareWorkload(activeElapsed:number[],queuedExpected:number[],expected:number,capacity:number):number{
  if(!Number.isInteger(capacity)||capacity<1||activeElapsed.length>capacity)throw new Error('Invalid room capacity state');
  return (activeElapsed.reduce((n,e)=>n+expectedUniformResidual(expected,e),0)+queuedExpected.reduce((a,b)=>a+b,0))/capacity;
}
function actionKey(a:RoutingAction){return `${a.visitStepId}/${a.roomId}`;}
function compareStable(observation:RoutingObservation,a:RoutingAction,b:RoutingAction){const sa=observation.steps.find(x=>x.visitStepId===a.visitStepId)!,sb=observation.steps.find(x=>x.visitStepId===b.visitStepId)!,ra=observation.rooms.find(x=>x.roomId===a.roomId)!,rb=observation.rooms.find(x=>x.roomId===b.roomId)!;return sa.displayOrder-sb.displayOrder||ra.sortOrder-rb.sortOrder||a.visitStepId.localeCompare(b.visitStepId)||a.roomId.localeCompare(b.roomId);}
function toCandidates(observation:RoutingObservation,valid:ValidActionSet):RoutingCandidate[]{const steps=new Map(observation.steps.map(s=>[s.visitStepId,s])),rooms=new Map(observation.rooms.map(r=>[r.roomId,r]));return valid.actions.map(a=>{const s=steps.get(a.visitStepId)!,r=rooms.get(a.roomId)!;return{visitStepId:s.strategyVisitStepId,visitStepDisplayOrder:s.displayOrder,room:{id:r.strategyRoomId,roomNumber:r.roomId,sortOrder:r.sortOrder},inServiceCount:r.inServiceCount,waitingCount:r.waitingCount,effectiveAverageProcessTimeSeconds:s.expectedAverageProcessTimeSeconds,estimatedWaitingSeconds:(r.inServiceCount+r.waitingCount)*s.expectedAverageProcessTimeSeconds};});}

export class ObservableHeuristicPolicy {
  private readonly system=new SystemCompatibilityPolicy();private readonly roundRobin=new RoundRobinStrategy();
  constructor(readonly name:HeuristicName,private readonly workflow:string,private readonly profile:string){}
  decide(snapshot:ResearchEpisodeSnapshotV1,observation:RoutingObservation,valid:ValidActionSet):HeuristicDecision{
    const sys=this.system.decide(observation,valid).action;let action=sys,reason='SYSTEM_COMPATIBILITY',scoreMs:number|undefined,diagnostics:Record<string,number|boolean>|undefined;
    const useRoundRobin=this.name==='ROUND_ROBIN'||(this.name==='CONDITIONAL_RR_SYSTEM'&&this.workflow==='SEQUENTIAL'&&this.profile==='HOMOGENEOUS');
    if(useRoundRobin){const candidates=toCandidates(observation,valid),selected=this.roundRobin.select(candidates);const index=candidates.findIndex(c=>c.visitStepId===selected.selectedVisitStepId&&c.room.id===selected.selectedRoomId);action=valid.actions[index];reason=this.name==='ROUND_ROBIN'?'ROUND_ROBIN':'CONDITIONAL_ROUND_ROBIN';}
    else if(this.name==='RESIDUAL_WORKLOAD_ETA'||this.name==='PROJECTED_WORKLOAD'){
      const scored=valid.actions.map(candidate=>{const room=snapshot.rooms.find(r=>r.id===candidate.roomId)!,definition=snapshot.scenario.steps.find(s=>s.id===candidate.visitStepId)!,observed=observation.rooms.find(r=>r.roomId===candidate.roomId)!;const expectedMs=definition.expectedAverageProcessTimeSeconds*1000;const activeElapsed:number[]=[];
        if(room.active){const patient=snapshot.patients.find(p=>p.patientId===room.active!.patientId),step=patient?.steps.find(s=>s.stepId===room.active!.serviceId);if(step?.state.startedAtMs===undefined)throw new Error('Active service missing observable startedAtMs');activeElapsed.push(snapshot.now-step.state.startedAtMs);}
        const queuedExpected=room.queue.map(()=>expectedMs);const residual=capacityAwareWorkload(activeElapsed,queuedExpected,expectedMs,observed.capacity);const projected=residual+(this.name==='PROJECTED_WORKLOAD'?expectedMs/observed.capacity:0);return{candidate,score:projected,residual,elapsed:activeElapsed[0]??0,distributionExceeded:activeElapsed.some(e=>e>=1.2*expectedMs)};});
      scored.sort((a,b)=>a.score-b.score||compareStable(observation,a.candidate,b.candidate));action=scored[0].candidate;scoreMs=scored[0].score;reason=this.name;diagnostics={residualWorkloadMs:scored[0].residual,activeElapsedMs:scored[0].elapsed,distributionExceeded:scored[0].distributionExceeded};
    }
    if(!valid.actions.some(a=>actionKey(a)===actionKey(action)))throw new Error(`${this.name} selected invalid action`);
    return{action,reason,scoreMs,systemAction:sys,differsFromSystem:actionKey(action)!==actionKey(sys),diagnostics};
  }
}

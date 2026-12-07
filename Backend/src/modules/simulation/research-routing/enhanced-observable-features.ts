import { ResearchEpisodeSnapshotV1 } from './research-episode.controller';
import { RoutingAction, RoutingObservation } from './research-routing.types';

export interface EnhancedObservableFeaturesV1 { schemaVersion: 1; f1QueueWorkload: number[]; f2DagProgress: number[]; }

/** Research-only decision-time summaries. Actual durations, endsAtMs, future arrivals, and outcomes are excluded. */
export function extractEnhancedObservableFeatures(snapshot: ResearchEpisodeSnapshotV1, observation: RoutingObservation, action: RoutingAction): EnhancedObservableFeaturesV1 {
  const room=snapshot.rooms.find(item=>item.id===action.roomId)!;const definition=snapshot.scenario.steps.find(item=>item.id===action.visitStepId)!;
  const patient=snapshot.patients.find(item=>item.patientId===observation.patientId)!;const ages=room.queue.map(item=>snapshot.now-item.queuedAtMs);
  const activeStarted=room.active?patientStep(snapshot,room.active.patientId,room.active.serviceId)?.startedAtMs:undefined;
  const elapsed=activeStarted===undefined?0:snapshot.now-activeStarted;const expectedMs=definition.expectedAverageProcessTimeSeconds*1000;
  const roomLoads=snapshot.rooms.map(item=>(item.queue.length+(item.active?1:0))*item.expectedAverageProcessTimeSeconds);
  const meanLoad=roomLoads.reduce((a,b)=>a+b,0)/Math.max(1,roomLoads.length);const variance=roomLoads.reduce((sum,value)=>sum+(value-meanLoad)**2,0)/Math.max(1,roomLoads.length);
  const f1QueueWorkload=[ages.length?ages.reduce((a,b)=>a+b,0)/ages.length/20_000_000:0,ages.length?Math.max(...ages)/20_000_000:0,
    elapsed/20_000_000,Math.max(0,expectedMs-elapsed)/20_000_000,snapshot.rooms.reduce((n,item)=>n+item.queue.length,0)/100,
    snapshot.rooms.filter(item=>item.active).length/Math.max(1,snapshot.rooms.length),meanLoad/90_000,Math.sqrt(variance)/90_000,
    ((room.queue.length+(room.active?1:0))*room.expectedAverageProcessTimeSeconds)/90_000];
  const status=new Map(patient.steps.map(item=>[item.stepId,item.state.status]));const downstream=transitiveDownstream(snapshot,action.visitStepId);
  const f2DagProgress=[patient.steps.filter(item=>item.state.status!=='COMPLETED').length/Math.max(1,patient.steps.length),patient.steps.filter(item=>item.state.status==='READY').length/Math.max(1,patient.steps.length),
    patient.steps.filter(item=>item.state.status==='COMPLETED').length/Math.max(1,patient.steps.length),definition.dependencies.filter(id=>status.get(id)!=='COMPLETED').length/Math.max(1,definition.dependencies.length),
    downstream.length/Math.max(1,snapshot.scenario.steps.length),downstream.filter(id=>status.get(id)!=='COMPLETED').length/Math.max(1,snapshot.scenario.steps.length),
    downstream.reduce((sum,id)=>sum+(snapshot.scenario.steps.find(item=>item.id===id)?.expectedAverageProcessTimeSeconds??0),0)/4500,
    observation.steps.filter(step=>step.status==='READY'&&step.visitStepId!==action.visitStepId).length/Math.max(1,observation.steps.length)];
  if([...f1QueueWorkload,...f2DagProgress].some(value=>!Number.isFinite(value)))throw new Error('Enhanced observable feature is non-finite');
  return {schemaVersion:1,f1QueueWorkload,f2DagProgress};
}
function patientStep(snapshot:ResearchEpisodeSnapshotV1,patientId:string,stepId:string){return snapshot.patients.find(item=>item.patientId===patientId)?.steps.find(item=>item.stepId===stepId)?.state;}
function transitiveDownstream(snapshot:ResearchEpisodeSnapshotV1,start:string){const found=new Set<string>(),queue=[start];while(queue.length){const current=queue.shift()!;for(const step of snapshot.scenario.steps)if(step.dependencies.includes(current)&&!found.has(step.id)){found.add(step.id);queue.push(step.id);}}return [...found];}

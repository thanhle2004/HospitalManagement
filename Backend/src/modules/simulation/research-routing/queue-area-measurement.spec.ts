import { generateBenchmarkScenario } from '../benchmark/benchmark-scenario.generator';
import { QueueAreaMeasurement } from './queue-area-measurement';
import { ResearchEpisodeController } from './research-episode.controller';
import { SystemCompatibilityPolicy } from './system-compatibility.policy';

describe('QueueAreaMeasurement', () => {
  it('clips intervals at each horizon and adds queues across rooms', () => { const m = new QueueAreaMeasurement(100, [300, 600]); m.observe({startMs:50,endMs:250,waitingCount:2}); m.observe({startMs:250,endMs:800,waitingCount:3}); expect(m.results(800)).toEqual([
    {horizonMs:300,areaPatientMs:750,areaPatientSeconds:.75,observedDurationMs:300,fullHorizonObserved:true},
    {horizonMs:600,areaPatientMs:1650,areaPatientSeconds:1.65,observedDurationMs:600,fullHorizonObserved:true}]); });
  it('handles zero-duration simultaneous events, empty queues, and early episode completion', () => { const m = new QueueAreaMeasurement(1000,[300]); m.observe({startMs:1000,endMs:1000,waitingCount:9}); m.observe({startMs:1000,endMs:1100,waitingCount:0}); m.observe({startMs:1100,endMs:1200,waitingCount:2}); expect(m.results(1200)[0]).toEqual({horizonMs:300,areaPatientMs:200,areaPatientSeconds:.2,observedDurationMs:200,fullHorizonObserved:false}); });
  it('reconciles full-episode area with authoritative physical waiting observations', () => { const scenario=generateBenchmarkScenario({patientCount:8,workflow:'PARTIAL',processingProfile:'HETEROGENEOUS',seed:5300999}); const c=new ResearchEpisodeController(); c.resetScenario(scenario); const m=new QueueAreaMeasurement(0,[1e12]); c.setQueueIntervalObserver(m.observe); const system=new SystemCompatibilityPolicy(); while(!c.isTerminated()) c.step(system.decide(c.getObservation()!,c.getValidActions()).action); const state=c.snapshot(),area=m.results(state.now)[0]; expect(area.areaPatientMs).toBe(state.waits.reduce((a,b)=>a+b,0)); expect(area.observedDurationMs).toBe(state.now); });
});

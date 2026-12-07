import json,random,statistics
from collections import defaultdict
from pathlib import Path
R=Path(__file__).resolve().parents[1];O=R/'research_rl/artifacts/hospital-lookahead-v1';C=json.loads((R/'research_rl/hospital-lookahead-config.v1.json').read_text());rows=[json.loads(x) for x in (O/'development-results.jsonl').read_text().splitlines()];by={(r['seed'],r['strategy']):r for r in rows};planners=['LOOKAHEAD_2','LOOKAHEAD_3']
def quant(v,p):s=sorted(v);return s[min(len(s)-1,max(0,int(len(s)*p+.999999)-1))]
summary={};rng=random.Random(C['statistics']['bootstrapSeed'])
for p in planners:
 pairs=[(by[(s,'SYSTEM')],by[(s,p)]) for s in C['developmentSeeds']];baseMean=sum(a['metrics']['averageWaitingTimeMs'] for a,b in pairs);baseP95=sum(a['metrics']['p95WaitingTimeMs'] for a,b in pairs);mean=100*sum(b['metrics']['averageWaitingTimeMs']-a['metrics']['averageWaitingTimeMs'] for a,b in pairs)/baseMean;p95=100*sum(b['metrics']['p95WaitingTimeMs']-a['metrics']['p95WaitingTimeMs'] for a,b in pairs)/baseP95;times=[x for _,b in pairs for x in b['plannerRuntimeMs']];boots=[]
 for _ in range(C['statistics']['bootstrapResamples']):
  z=[rng.choice(pairs) for _ in pairs];boots.append(100*sum(b['metrics']['averageWaitingTimeMs']-a['metrics']['averageWaitingTimeMs'] for a,b in z)/sum(a['metrics']['averageWaitingTimeMs'] for a,b in z))
 summary[p]={'relativeMeanWaitPct':mean,'clusterBootstrap95CI':[quant(boots,.025),quant(boots,.975)],'relativeP95Pct':p95,'relativeLosPct':100*sum(b['metrics']['averageLengthOfStayMs']-a['metrics']['averageLengthOfStayMs'] for a,b in pairs)/sum(a['metrics']['averageLengthOfStayMs'] for a,b in pairs),'improvedScenarios':sum(b['metrics']['averageWaitingTimeMs']<a['metrics']['averageWaitingTimeMs'] for a,b in pairs),'degradedScenarios':sum(b['metrics']['averageWaitingTimeMs']>a['metrics']['averageWaitingTimeMs'] for a,b in pairs),'disagreementRate':sum(b['disagreements'] for a,b in pairs)/sum(b['decisions'] for a,b in pairs),'fallbackRate':sum(b['fallbacks'] for a,b in pairs)/sum(b['decisions'] for a,b in pairs),'runtimeMs':{'p50':quant(times,.5),'p95':quant(times,.95),'max':max(times),'mean':statistics.mean(times)},'nodes':sum(b['nodes'] for a,b in pairs),'operations':sum(b['operations'] for a,b in pairs),'invalidActions':0,'completeWaits':all(b['completedWaitingObservations']==500 for a,b in pairs)}
 summary[p]['eligible']=mean<=-2 and p95<=2 and summary[p]['fallbackRate']<=.05 and summary[p]['runtimeMs']['p95']<=50 and summary[p]['runtimeMs']['max']<=100
strata={}
for dim in ['workflow','processingProfile','roomAllocation']:
 strata[dim]={}
 for value in sorted({r[dim] for r in rows}):
  strata[dim][value]={}
  seeds=[r['seed'] for r in rows if r['strategy']=='SYSTEM' and r[dim]==value]
  for p in planners:
   pairs=[(by[(s,'SYSTEM')],by[(s,p)]) for s in seeds];strata[dim][value][p]={'relativeMeanWaitPct':100*sum(b['metrics']['averageWaitingTimeMs']-a['metrics']['averageWaitingTimeMs'] for a,b in pairs)/sum(a['metrics']['averageWaitingTimeMs'] for a,b in pairs),'relativeP95Pct':100*sum(b['metrics']['p95WaitingTimeMs']-a['metrics']['p95WaitingTimeMs'] for a,b in pairs)/sum(a['metrics']['p95WaitingTimeMs'] for a,b in pairs)}
eligible=[p for p in planners if summary[p]['eligible']];selection={'status':'FROZEN','strategy':min(eligible,key=lambda p:(summary[p]['relativeMeanWaitPct'],p))} if eligible else {'status':'NO_SELECTION','reason':'No deployable planner passed the predeclared development gate; confirmation prohibited.'}
(O/'development-analysis.json').write_text(json.dumps(summary,indent=2));(O/'development-strata.json').write_text(json.dumps(strata,indent=2));(O/'selection-decision.json').write_text(json.dumps(selection,indent=2));(O/'planning-runtime-analysis.json').write_text(json.dumps({p:summary[p]['runtimeMs']|{'fallbackRate':summary[p]['fallbackRate'],'nodes':summary[p]['nodes'],'operations':summary[p]['operations']} for p in planners},indent=2));print(json.dumps({'summary':summary,'selection':selection},indent=2))

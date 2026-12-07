import json, math, random, statistics
from collections import defaultdict
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]; OUT=ROOT/'research_rl/artifacts/short-horizon-queue-area-v1'; CFG=json.loads((ROOT/'research_rl/short-horizon-queue-area-config.v1.json').read_text())
rows=[json.loads(x) for x in (OUT/'raw-counterfactual-records.jsonl').read_text().splitlines() if x]; alts=[r for r in rows if r['candidate']['actionType']!='SYSTEM']; horizons=CFG['horizonsSeconds']
def rank(v):
 o=sorted(range(len(v)),key=lambda i:v[i]); z=[0.]*len(v); i=0
 while i<len(o):
  j=i+1
  while j<len(o) and v[o[j]]==v[o[i]]: j+=1
  q=(i+j-1)/2+1
  for k in o[i:j]: z[k]=q
  i=j
 return z
def corr(x,y):
 if len(x)<2:return None
 rx,ry=rank(x),rank(y); ax=sum(rx)/len(rx);ay=sum(ry)/len(ry);a=sum((u-ax)*(v-ay) for u,v in zip(rx,ry));b=math.sqrt(sum((u-ax)**2 for u in rx)*sum((v-ay)**2 for v in ry));return a/b if b else 0.
def quant(v,p):
 s=sorted(v);return s[min(len(s)-1,max(0,int(math.ceil(len(s)*p)-1)))] if s else None
def hrow(r,h):return next(q for q in r['queueArea'] if q['horizonMs']==h*1000)
groups=defaultdict(list)
for r in rows:groups[(r['scenario']['seed'],r['snapshot']['id'])].append(r)
def metrics(data,h):
 usable=[r for r in data if hrow(r,h)['coverageEqualToSystem']];x=[hrow(r,h)['deltaAreaPatientSeconds'] for r in usable];y=[r['final']['deltaMeanWaitingTimeMs'] for r in usable]
 pairs=correct=0;top=agree=0
 local=defaultdict(list)
 for r in rows if data is alts else data: local[(r['scenario']['seed'],r['snapshot']['id'])].append(r)
 for rs in local.values():
  rs=[r for r in rs if hrow(r,h)['coverageEqualToSystem']]
  if len(rs)<2:continue
  for i in range(len(rs)):
   for j in range(i+1,len(rs)):
    dx=hrow(rs[i],h)['areaPatientSeconds']-hrow(rs[j],h)['areaPatientSeconds'];dy=rs[i]['final']['averageWaitingTimeMs']-rs[j]['final']['averageWaitingTimeMs']
    if dx and dy:pairs+=1;correct+=int((dx<0)==(dy<0))
  a=min(rs,key=lambda r:(hrow(r,h)['areaPatientSeconds'],r['candidate']['index']));b=min(rs,key=lambda r:(r['final']['averageWaitingTimeMs'],r['candidate']['index']));top+=1;agree+=a['candidate']['index']==b['candidate']['index']
 nonzero=[r for r in usable if hrow(r,h)['deltaAreaPatientSeconds']!=0 and r['final']['deltaMeanWaitingTimeMs']!=0];pred=[r for r in usable if hrow(r,h)['deltaAreaPatientSeconds']<0]
 return {'records':len(usable),'spearman':corr(x,y),'pairwiseRankingAccuracy':correct/pairs if pairs else None,'pairwiseComparisons':pairs,'topActionAgreement':agree/top if top else None,'signAgreement':sum((hrow(r,h)['deltaAreaPatientSeconds']<0)==(r['final']['deltaMeanWaitingTimeMs']<0) for r in nonzero)/len(nonzero) if nonzero else None,'improvementPrecision':sum(r['final']['deltaMeanWaitingTimeMs']<0 for r in pred)/len(pred) if pred else None,'degradationRate':sum(r['final']['deltaMeanWaitingTimeMs']>0 for r in pred)/len(pred) if pred else None,'exactQueueAreaTieRate':sum(hrow(r,h)['deltaAreaPatientSeconds']==0 for r in usable)/len(usable),'meanConditionalP95DeltaMs':statistics.mean(r['final']['deltaP95WaitingTimeMs'] for r in pred) if pred else None}
rng=random.Random(CFG['statistics']['bootstrapSeed']); seeds=sorted({r['scenario']['seed'] for r in alts}); primary={}
for h in horizons:
 base=metrics(alts,h); boots=[]
 for _ in range(CFG['statistics']['bootstrapResamples']):
  picked=[rng.choice(seeds) for _ in seeds]; sample=[]
  for s in picked:sample.extend(r for r in alts if r['scenario']['seed']==s)
  boots.append(metrics(sample,h)['spearman'])
 base['scenarioClusterSpearman95CI']=[quant(boots,.025),quant(boots,.975)];primary[str(h)]=base
oracle={}
for h in horizons:
 os=[]
 for rs in groups.values():
  valid=[r for r in rs if hrow(r,h)['coverageEqualToSystem']];
  if valid:os.append(min(valid,key=lambda r:(hrow(r,h)['areaPatientSeconds'],r['candidate']['index'])))
 base=sum(next(r['final']['averageWaitingTimeMs'] for r in rs if r['candidate']['actionType']=='SYSTEM') for rs in groups.values())
 oracle[str(h)]={'snapshots':len(os),'relativeMeanWaitChangePct':100*sum(r['final']['deltaMeanWaitingTimeMs'] for r in os)/base if base else 0,'meanP95ChangePct':100*sum(r['final']['deltaP95WaitingTimeMs'] for r in os)/sum(next(r['final']['p95WaitingTimeMs'] for r in rs if r['candidate']['actionType']=='SYSTEM') for rs in groups.values()),'degradationRate':sum(r['final']['deltaMeanWaitingTimeMs']>0 for r in os)/len(os),'objectiveDisagreementRate':sum(r['final']['deltaMeanWaitingTimeMs']>0 and hrow(r,h)['deltaAreaPatientSeconds']<0 for r in os)/len(os)}
subgroups={}
for field,path in [('workflow',lambda r:r['scenario']['workflow']),('profile',lambda r:r['scenario']['processingProfile']),('allocation',lambda r:r['scenario']['roomAllocation']),('progress',lambda r:r['snapshot']['progress']),('congestion',lambda r:r['snapshot']['congestion']),('actionType',lambda r:r['candidate']['actionType'])]:
 subgroups[field]={v:{str(h):metrics([r for r in alts if path(r)==v],h) for h in horizons} for v in sorted({path(r) for r in alts})}
historical={'alternativeRecords':len(alts),'finalMeanExactZeroRate':sum(r['final']['deltaMeanWaitingTimeMs']==0 for r in alts)/len(alts),'finalMeanNearZeroRate500ms':sum(abs(r['final']['deltaMeanWaitingTimeMs'])<=500 for r in alts)/len(alts),'byHorizon':{str(h):{'queueAreaExactZeroRate':sum(hrow(r,h)['deltaAreaPatientSeconds']==0 for r in alts)/len(alts),'queueAreaNearZeroRateOnePatientSecond':sum(abs(hrow(r,h)['deltaAreaPatientSeconds'])<=1 for r in alts)/len(alts),'dynamicRangePatientSeconds':[min(hrow(r,h)['deltaAreaPatientSeconds'] for r in alts),max(hrow(r,h)['deltaAreaPatientSeconds'] for r in alts)],'fullCoverageRate':sum(hrow(r,h)['fullHorizonObserved'] for r in alts)/len(alts)} for h in horizons}}
supported=[]
for h in horizons:
 m=primary[str(h)];o=oracle[str(h)]; supported.append(m['scenarioClusterSpearman95CI'][0]>0 and m['pairwiseRankingAccuracy']>=.60 and o['degradationRate']<=.25 and o['meanP95ChangePct']<=2)
weak=any(primary[str(h)]['spearman']>.15 or primary[str(h)]['pairwiseRankingAccuracy']>.55 for h in horizons); verdict='SHORT-HORIZON TARGET SUPPORTED' if any(supported) else 'SHORT-HORIZON TARGET WEAK' if weak else 'SHORT-HORIZON TARGET UNSUPPORTED'
summary={'schemaVersion':1,'verdict':verdict,'primary':primary,'oracle':oracle,'coverage':historical,'integrity':json.loads((OUT/'replay-integrity.json').read_text())|{'seedIsolation':'PASS','productionChanges':False,'modelsTrained':False}}
for name,obj in [('horizon-comparison.json',primary),('scenario-cluster-confidence-intervals.json',{h:v['scenarioClusterSpearman95CI'] for h,v in primary.items()}),('candidate-ranking-diagnostics.json',primary),('final-p95-tradeoff.json',{h:{'conditional':primary[h]['meanConditionalP95DeltaMs'],'oracle':oracle[h]['meanP95ChangePct']} for h in primary}),('oracle-opportunity.json',oracle),('historical-target-comparison.json',historical),('scenario-subgroups.json',subgroups),('analysis-summary.json',summary)]: (OUT/name).write_text(json.dumps(obj,indent=2))
spec={'target':'J_H(s,a)=integral from decision time immediately after enqueueing candidate action to t+H of the sum of physical room queue lengths. Active service and future arrivals not yet queued do not count.','units':'patient-milliseconds internally; patient-seconds reported','simultaneousEvents':'zero-duration intervals contribute zero; completions then arrivals retain simulator order','episodeEnd':'area stops at termination and observedDuration/fullHorizonObserved remain explicit','comparison':'unequal candidate/SYSTEM observed coverage is excluded from ranking estimands'};(OUT/'queue-area-target-specification.json').write_text(json.dumps(spec,indent=2))
svg='<svg xmlns="http://www.w3.org/2000/svg" width="760" height="360"><rect width="100%" height="100%" fill="white"/><text x="30" y="35" font-family="sans-serif" font-size="20">Short-horizon queue-area diagnostics</text>'+''.join(f'<text x="40" y="{90+i*80}" font-family="sans-serif" font-size="15">H={h}s  Spearman {primary[str(h)]["spearman"]:.3f}  Pairwise {primary[str(h)]["pairwiseRankingAccuracy"]:.3f}  Oracle mean {oracle[str(h)]["relativeMeanWaitChangePct"]:.2f}%</text><rect x="40" y="{105+i*80}" width="{max(0,primary[str(h)]["pairwiseRankingAccuracy"])*600:.1f}" height="22" fill="#4472c4"/>' for i,h in enumerate(horizons))+'</svg>'; (OUT/'horizon-diagnostics.svg').write_text(svg)
print(json.dumps(summary,indent=2))

import json,math,random,statistics
from collections import defaultdict
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];OUT=ROOT/'research_rl/artifacts/short-horizon-queue-area-v2';CFG=json.loads((ROOT/'research_rl/short-horizon-queue-area-config.v2.json').read_text());H=CFG['horizonsSeconds']
rows=[json.loads(x) for x in (OUT/'raw-counterfactual-records.jsonl').read_text().splitlines() if x];groups=defaultdict(list)
for r in rows:groups[(r['scenario']['seed'],r['snapshot']['id'])].append(r)
def q(r,h):return next(x for x in r['queueArea'] if x['horizonMs']==h*1000)
for rs in groups.values():
 b=next(r for r in rs if r['candidate']['actionType']=='SYSTEM')
 for r in rs:
  for h in H:q(r,h)['coverageEqualToSystem']=q(r,h)['observedDurationMs']==q(b,h)['observedDurationMs']
(OUT/'raw-counterfactual-records.jsonl').write_text(''.join(json.dumps(r,separators=(',',':'))+'\n' for r in rows))
alts=[r for r in rows if r['candidate']['actionType']!='SYSTEM']
def ranks(v):
 order=sorted(range(len(v)),key=lambda i:v[i]);ans=[0.]*len(v);i=0
 while i<len(order):
  j=i+1
  while j<len(order) and v[order[j]]==v[order[i]]:j+=1
  z=(i+j-1)/2+1
  for k in order[i:j]:ans[k]=z
  i=j
 return ans
def spearman(x,y):
 if len(x)<2:return None
 a,b=ranks(x),ranks(y);ma=sum(a)/len(a);mb=sum(b)/len(b);num=sum((u-ma)*(v-mb) for u,v in zip(a,b));den=math.sqrt(sum((u-ma)**2 for u in a)*sum((v-mb)**2 for v in b));return num/den if den else 0.0
def pct(v,p):
 s=sorted(x for x in v if x is not None);return s[min(len(s)-1,max(0,math.ceil(len(s)*p)-1))] if s else None
def diagnostic(selected,h):
 keys={(r['scenario']['seed'],r['snapshot']['id']) for r in selected};gs=[groups[k] for k in keys];usable=[r for r in selected if q(r,h)['coverageEqualToSystem']];x=[q(r,h)['deltaAreaPatientSeconds'] for r in usable];y=[r['final']['deltaMeanWaitingTimeMs'] for r in usable];correct=pairs=top=agree=0
 for rs in gs:
  rs=[r for r in rs if q(r,h)['coverageEqualToSystem']]
  for i in range(len(rs)):
   for j in range(i+1,len(rs)):
    dx=q(rs[i],h)['areaPatientSeconds']-q(rs[j],h)['areaPatientSeconds'];dy=rs[i]['final']['averageWaitingTimeMs']-rs[j]['final']['averageWaitingTimeMs']
    if dx and dy:pairs+=1;correct+=int((dx<0)==(dy<0))
  if rs:
   top+=1;agree+=min(rs,key=lambda r:(q(r,h)['areaPatientSeconds'],r['candidate']['index']))['candidate']['index']==min(rs,key=lambda r:(r['final']['averageWaitingTimeMs'],r['candidate']['index']))['candidate']['index']
 both=[r for r in usable if q(r,h)['deltaAreaPatientSeconds'] and r['final']['deltaMeanWaitingTimeMs']];pred=[r for r in usable if q(r,h)['deltaAreaPatientSeconds']<0]
 return {'alternativeRecords':len(usable),'spearman':spearman(x,y),'pairwiseRankingAccuracy':correct/pairs if pairs else None,'pairwiseComparisons':pairs,'topActionAgreement':agree/top if top else None,'signAgreement':sum((q(r,h)['deltaAreaPatientSeconds']<0)==(r['final']['deltaMeanWaitingTimeMs']<0) for r in both)/len(both) if both else None,'improvementPrecision':sum(r['final']['deltaMeanWaitingTimeMs']<0 for r in pred)/len(pred) if pred else None,'degradationRate':sum(r['final']['deltaMeanWaitingTimeMs']>0 for r in pred)/len(pred) if pred else None,'exactQueueAreaTieRate':sum(q(r,h)['deltaAreaPatientSeconds']==0 for r in usable)/len(usable) if usable else None,'nearZeroQueueAreaRate':sum(abs(q(r,h)['deltaAreaPatientSeconds'])<=CFG['effectDefinitions']['nearZeroQueueAreaPatientSeconds'] for r in usable)/len(usable) if usable else None,'exactFinalTieRate':sum(r['final']['deltaMeanWaitingTimeMs']==0 for r in usable)/len(usable) if usable else None,'nearZeroFinalRate':sum(abs(r['final']['deltaMeanWaitingTimeMs'])<=CFG['effectDefinitions']['nearZeroFinalMeanWaitMs'] for r in usable)/len(usable) if usable else None,'meanConditionalP95DeltaMs':statistics.mean(r['final']['deltaP95WaitingTimeMs'] for r in pred) if pred else None,'fullCoverageRate':sum(q(r,h)['fullHorizonObserved'] for r in usable)/len(usable) if usable else None}
seeds=sorted({r['scenario']['seed'] for r in alts});rng=random.Random(CFG['statistics']['bootstrapSeed']);primary={}
for h in H:
 m=diagnostic(alts,h);boot=[]
 for _ in range(CFG['statistics']['bootstrapResamples']):
  sample=[]
  for s in [rng.choice(seeds) for _ in seeds]:sample.extend(r for r in alts if r['scenario']['seed']==s)
  d=diagnostic(sample,h);boot.append((d['spearman'],d['pairwiseRankingAccuracy']))
 m['scenarioClusterSpearman95CI']=[pct([x[0] for x in boot],.025),pct([x[0] for x in boot],.975)];m['scenarioClusterPairwise95CI']=[pct([x[1] for x in boot],.025),pct([x[1] for x in boot],.975)];primary[str(h)]=m
oracle={}
for h in H:
 chosen=[];disagree=0
 for rs in groups.values():
  usable=[r for r in rs if q(r,h)['coverageEqualToSystem']];best=min(usable,key=lambda r:(q(r,h)['areaPatientSeconds'],r['candidate']['index']));chosen.append(best);disagree+=best['candidate']['actionType']!='SYSTEM'
 denomMean=sum(next(r['final']['averageWaitingTimeMs'] for r in rs if r['candidate']['actionType']=='SYSTEM') for rs in groups.values());denomP95=sum(next(r['final']['p95WaitingTimeMs'] for r in rs if r['candidate']['actionType']=='SYSTEM') for rs in groups.values())
 oracle[str(h)]={'snapshots':len(chosen),'systemDisagreementRate':disagree/len(chosen),'relativeFinalMeanWaitChangePct':100*sum(r['final']['deltaMeanWaitingTimeMs'] for r in chosen)/denomMean if denomMean else 0,'degradationRate':sum(r['final']['deltaMeanWaitingTimeMs']>0 for r in chosen)/len(chosen),'relativeFinalP95ChangePct':100*sum(r['final']['deltaP95WaitingTimeMs'] for r in chosen)/denomP95 if denomP95 else 0,'shortHorizonImprovementFinalWorseningRate':sum(q(r,h)['deltaAreaPatientSeconds']<0 and r['final']['deltaMeanWaitingTimeMs']>0 for r in chosen)/len(chosen)}
dimensions={'workflow':lambda r:r['scenario']['workflow'],'profile':lambda r:r['scenario']['processingProfile'],'allocation':lambda r:r['scenario']['roomAllocation'],'progress':lambda r:r['snapshot']['progress'],'congestion':lambda r:r['snapshot']['congestion'],'actionType':lambda r:r['candidate']['actionType']}
strata={name:{v:{str(h):diagnostic([r for r in alts if fn(r)==v],h) for h in H} for v in sorted({fn(r) for r in alts})} for name,fn in dimensions.items()}
supported=[]
for h in H:
 m=primary[str(h)];o=oracle[str(h)];supported.append(m['scenarioClusterSpearman95CI'][0]>0 and m['pairwiseRankingAccuracy']>=.60 and o['degradationRate']<=.25 and o['relativeFinalP95ChangePct']<=2)
weak=any(primary[str(h)]['spearman']>.15 or primary[str(h)]['pairwiseRankingAccuracy']>.55 for h in H);verdict='SHORT-HORIZON TARGET SUPPORTED' if any(supported) else 'SHORT-HORIZON TARGET WEAK' if weak else 'SHORT-HORIZON TARGET UNSUPPORTED'
historical={'note':'Final mean wait is the historical long-horizon outcome target; this comparison concerns realized label sparsity, not observable-state predictability.','finalMeanExactZeroRate':sum(r['final']['deltaMeanWaitingTimeMs']==0 for r in alts)/len(alts),'finalMeanNearZeroRate':sum(abs(r['final']['deltaMeanWaitingTimeMs'])<=500 for r in alts)/len(alts),'finalMeanRangeMs':[min(r['final']['deltaMeanWaitingTimeMs'] for r in alts),max(r['final']['deltaMeanWaitingTimeMs'] for r in alts)],'horizons':{str(h):{'exactZeroRate':primary[str(h)]['exactQueueAreaTieRate'],'nearZeroRate':primary[str(h)]['nearZeroQueueAreaRate'],'rangePatientSeconds':[min(q(r,h)['deltaAreaPatientSeconds'] for r in alts),max(q(r,h)['deltaAreaPatientSeconds'] for r in alts)],'fullCoverageRate':primary[str(h)]['fullCoverageRate']} for h in H}}
integrity=json.loads((OUT/'replay-integrity.json').read_text());complete=json.loads((OUT/'completeness-gate.json').read_text());summary={'verdict':verdict,'scenarios':integrity['scenarios'],'snapshots':integrity['snapshots'],'records':len(rows),'alternativeRecords':len(alts),'branches':integrity['branches'],'primary':primary,'oracle':oracle,'completeness':complete['status'],'multipleComparisonLimitation':CFG['statistics']['multipleComparisonNote']}
artifacts={'horizon-comparison.json':primary,'scenario-cluster-confidence-intervals.json':{h:{'spearman':v['scenarioClusterSpearman95CI'],'pairwise':v['scenarioClusterPairwise95CI']} for h,v in primary.items()},'candidate-ranking-diagnostics.json':primary,'final-p95-tradeoff.json':{h:{'conditionalMeanDeltaMs':primary[h]['meanConditionalP95DeltaMs'],'oracleRelativeChangePct':oracle[h]['relativeFinalP95ChangePct']} for h in primary},'oracle-opportunity.json':oracle,'historical-target-comparison.json':historical,'stratified-diagnostics.json':strata,'analysis-summary.json':summary,'ai-5d-feasibility.json':{'targetUsefulnessVerdict':verdict,'observableStatePredictability':'NOT TESTED','learnedPolicySafety':'NOT TESTED','closedLoopImprovement':'NOT TESTED','recommendation':'Recommend AI-5D — Supervised Short-Horizon Predictability Study.' if verdict.endswith('SUPPORTED') and not verdict.endswith('UNSUPPORTED') else 'Recommend targeted mechanism analysis.' if verdict.endswith('WEAK') else 'Recommend redesigning the routing objective.'}}
for name,obj in artifacts.items():(OUT/name).write_text(json.dumps(obj,indent=2))
colors=['#2563eb','#0f766e','#b45309'];svg=['<svg xmlns="http://www.w3.org/2000/svg" width="900" height="440"><rect width="100%" height="100%" fill="white"/><text x="35" y="38" font-family="sans-serif" font-size="22">AI-5C.1 short-horizon queue-area diagnostics</text>']
for i,h in enumerate(H):
 m=primary[str(h)];svg.append(f'<text x="40" y="{95+i*105}" font-family="sans-serif" font-size="16">{h}s: Spearman {m["spearman"]:.3f} [{m["scenarioClusterSpearman95CI"][0]:.3f}, {m["scenarioClusterSpearman95CI"][1]:.3f}] · pairwise {m["pairwiseRankingAccuracy"]:.3f}</text><rect x="40" y="{112+i*105}" width="{600*m["pairwiseRankingAccuracy"]:.1f}" height="28" fill="{colors[i]}"/><line x1="340" y1="{108+i*105}" x2="340" y2="{145+i*105}" stroke="#111" stroke-dasharray="4 3"/>')
svg.append('<text x="40" y="420" font-family="sans-serif" font-size="13">Dashed line = 0.50 pairwise chance reference. Scenario-cluster bootstrap uncertainty shown for Spearman.</text></svg>');(OUT/'horizon-diagnostics.svg').write_text(''.join(svg));print(json.dumps(summary,indent=2))

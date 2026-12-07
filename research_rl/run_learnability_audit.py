"""Bounded Phase AI-4C.1 learning curves, ablations, and diagnostic analyses."""
from __future__ import annotations
import csv,json,math,random,hashlib
from collections import Counter,defaultdict
from pathlib import Path
import numpy as np

ROOT=Path(__file__).resolve().parents[1];SRC=ROOT/'research_rl/artifacts/counterfactual-learning-v1';OUT=ROOT/'research_rl/artifacts/learnability-audit-v1'
def load(split):return [json.loads(x) for x in (SRC/f'{split}.jsonl').read_text().splitlines() if x]
def base(row):
 x=row['modelInputs'];return np.asarray(x['globalFeatures']+x['alternativeFeatures']+x['systemFeatures']+x['validCandidateMeanFeatures'],dtype=np.float32)
def ranks(v):
 order=np.argsort(v,kind='stable');result=np.empty(len(v));i=0
 while i<len(v):
  j=i+1
  while j<len(v) and v[order[j]]==v[order[i]]:j+=1
  result[order[i:j]]=(i+j-1)/2+1;i=j
 return result
def pairwise(rows,y,p):
 groups=defaultdict(list)
 for i,row in enumerate(rows):groups[row['snapshot']['hash']].append(i)
 ok=total=0
 for ids in groups.values():
  for a in range(len(ids)):
   for b in range(a+1,len(ids)):
    i,j=ids[a],ids[b]
    if y[i]!=y[j]:total+=1;ok+=int((y[i]<y[j])==(p[i]<p[j]))
 return ok/max(1,total)
enh={}
for line in (OUT/'enhanced-features.jsonl').read_text().splitlines():
 r=json.loads(line);enh[(r['split'],r['snapshotId'],r['candidateIndex'])]=r
def features(row,level):
 x=base(row);e=enh[(row['split'],row['snapshot']['id'],row['candidates']['alternativeIndex'])]
 if level in ('F1','F2'):x=np.r_[x,np.asarray(e['f1QueueWorkload'],dtype=np.float32)]
 if level=='F2':x=np.r_[x,np.asarray(e['f2DagProgress'],dtype=np.float32)]
 return x.astype(np.float32)
def target(rows):return np.asarray([r['labels']['deltaMeanWaitingTimeMs']/1000 for r in rows],dtype=np.float32)
def score(rows,y,p):
 err=p-y;tp=sum((p<0)&(y<0));fp=sum((p<0)&(y>=0));fn=sum((p>=0)&(y<0));rx,ry=ranks(y),ranks(p)
 return {'records':len(rows),'maeSeconds':float(np.mean(abs(err))),'rmseSeconds':float(np.sqrt(np.mean(err**2))),'biasSeconds':float(np.mean(err)),'spearman':float(np.corrcoef(rx,ry)[0,1]) if np.std(rx) and np.std(ry) else None,'pairwiseRankingAccuracy':pairwise(rows,y,p),'improvementPrecision':float(tp/max(1,tp+fp)),'improvementRecall':float(tp/max(1,tp+fn)),'predictedImprovementRate':float(np.mean(p<0))}
def fit_nonlinear(rows,level,seed=4800001):
 x=np.stack([features(r,level) for r in rows]);y=target(rows);rng=np.random.default_rng(seed);w=rng.normal(0,1/math.sqrt(x.shape[1]),(x.shape[1],32));b=rng.normal(0,.1,32);hidden=np.tanh(x@w+b);design=np.c_[np.ones(len(x)),x,hidden];coef=np.linalg.solve(design.T@design+1e-2*np.eye(design.shape[1]),design.T@y);return w,b,coef
def predict_nonlinear(model,rows,level):
 w,b,coef=model;x=np.stack([features(r,level) for r in rows]);return np.c_[np.ones(len(x)),x,np.tanh(x@w+b)]@coef
def ridge(train,rows,level):
 x=np.stack([features(r,level) for r in train]);y=target(train);d=np.c_[np.ones(len(x)),x];coef=np.linalg.solve(d.T@d+1e-3*np.eye(d.shape[1]),d.T@y);z=np.stack([features(r,level) for r in rows]);return np.c_[np.ones(len(z)),z]@coef
def write_csv(name,rows):
 with (OUT/name).open('w',newline='') as f:w=csv.DictWriter(f,fieldnames=list(rows[0]));w.writeheader();w.writerows(rows)
def summarize(group):
 d=[r['labels']['deltaMeanWaitingTimeMs']/1000 for r in group];return {'candidateRecords':len(group),'independentScenarios':len({r['scenario']['seed'] for r in group}),'snapshots':len({r['snapshot']['hash'] for r in group}),'improvementFrequency':sum(x<0 for x in d)/len(d),'meanDeltaSeconds':float(np.mean(d)),'medianDeltaSeconds':float(np.median(d)),'worstDegradationSeconds':max(d),'p95TradeoffFrequencyAmongImprovements':sum(x<0 and r['labels']['deltaP95WaitingTimeMs']>0 for x,r in zip(d,group))/max(1,sum(x<0 for x in d))}
def main():
 train,val=load('train'),load('validation');train_seeds=sorted({r['scenario']['seed'] for r in train});learning=[]
 for fraction in (.25,.5,.75,1.0):
  count=max(1,round(len(train_seeds)*fraction));repeats=1 if fraction==1 else 3
  for repeat in range(repeats):
   selected={train_seeds[(i+repeat*count//2)%len(train_seeds)] for i in range(count)};subset=[r for r in train if r['scenario']['seed'] in selected]
   zero=np.zeros(len(val));eta=np.asarray([(r['diagnostics']['alternativeEstimatedWaitingMs']-r['diagnostics']['systemEstimatedWaitingMs'])/1000 for r in val]);rp=ridge(subset,val,'F0');model=fit_nonlinear(subset,'F0',4800001+repeat);mp=predict_nonlinear(model,val,'F0')
   for name,p in [('ZERO',zero),('IMMEDIATE_ETA',eta),('RIDGE',rp),('SMALL_NONLINEAR',mp)]:learning.append({'trainingFraction':fraction,'trainingScenarios':len(selected),'repeat':repeat,'model':name,**score(val,target(val),p)})
 write_csv('grouped-learning-curves.csv',learning)
 ablations=[]
 for level in ('F0','F1','F2'):
  rp=ridge(train,val,level);m=fit_nonlinear(train,level);mp=predict_nonlinear(m,val,level)
  for name,p in [('RIDGE',rp),('SMALL_NONLINEAR',mp)]:ablations.append({'featureSet':level,'model':name,'trainingScenarios':len(train_seeds),'validationScenarios':len({r['scenario']['seed'] for r in val}),**score(val,target(val),p)})
 write_csv('feature-ablation-results.csv',ablations)
 uncertainty=[];rng=np.random.default_rng(4800999);validation_seeds=sorted({r['scenario']['seed'] for r in val})
 for level in ('F0','F1','F2'):
  prediction=ridge(train,val,level);observed=score(val,target(val),prediction);boot=[]
  for _ in range(1000):
   sampled=rng.choice(validation_seeds,len(validation_seeds),replace=True);ids=[]
   for seed in sampled:ids.extend(i for i,r in enumerate(val) if r['scenario']['seed']==seed)
   boot.append(score([val[i] for i in ids],target(val)[ids],prediction[ids])['spearman'])
  uncertainty.append({'featureSet':level,'clusterUnit':'scenario seed','independentValidationScenarios':len(validation_seeds),'observedSpearman':observed['spearman'],'clusterBootstrap95PctCI':[float(np.quantile(boot,.025)),float(np.quantile(boot,.975))]})
 (OUT/'statistical-uncertainty.json').write_text(json.dumps({'schemaVersion':1,'resamples':1000,'results':uncertainty,'limitation':'Nine validation scenario clusters produce wide, composition-sensitive intervals.'},indent=2))
 existing=[r for r in json.loads((SRC/'validation-holdout-predictions.json').read_text()) if r['split']=='validation'];assert len(existing)==len(val);ep=np.asarray([r['predictedDeltaSeconds'] for r in existing])
 thresholds=[]
 for t in [-20000,-10000,-5000,-2500,-1000,0,1000,2500,5000,10000,20000]:
  selected=ep*1000<-t;actual=target(val);tp=sum(selected&(actual<0));degraded=sum(selected&(actual>0));thresholds.append({'requiredPredictedImprovementMs':t,'selectedRecords':int(sum(selected)),'coverage':float(np.mean(selected)),'precision':float(tp/max(1,sum(selected))),'falsePositives':int(degraded),'meanActualDeltaSelectedSeconds':float(np.mean(actual[selected])) if any(selected) else None,'p95WorseningRateSelected':float(np.mean([r['labels']['deltaP95WaitingTimeMs']>0 for r,s in zip(val,selected) if s])) if any(selected) else None})
 write_csv('threshold-precision-coverage.csv',thresholds)
 bins=[];edges=np.quantile(ep,[0,.2,.4,.6,.8,1]);
 for i in range(5):mask=(ep>=edges[i])&(ep<edges[i+1] if i<4 else ep<=edges[i+1]);bins.append({'bin':i+1,'lowerPredictedSeconds':float(edges[i]),'upperPredictedSeconds':float(edges[i+1]),'records':int(mask.sum()),'meanPredictedSeconds':float(ep[mask].mean()),'meanActualSeconds':float(target(val)[mask].mean()),'actualImprovementFrequency':float(np.mean(target(val)[mask]<0))})
 write_csv('prediction-calibration.csv',bins)
 combined=train+val;local=[]
 dimensions={'workflow':lambda r:r['scenario']['workflow'],'processingProfile':lambda r:r['scenario']['processingProfile'],'actionType':lambda r:'SYSTEM' if r['candidates']['alternativeIndex']==r['candidates']['systemIndex'] else ('ROOM_ONLY' if r['candidates']['alternativeCandidate']['visitStepId']==r['candidates']['systemCandidate']['visitStepId'] else 'STEP_AND_ROOM'),'etaDeltaBand':lambda r:'EQUAL' if r['diagnostics']['alternativeEstimatedWaitingMs']==r['diagnostics']['systemEstimatedWaitingMs'] else ('HIGHER' if r['diagnostics']['alternativeEstimatedWaitingMs']>r['diagnostics']['systemEstimatedWaitingMs'] else 'LOWER'),'congestion':lambda r:'CONGESTED' if r['modelInputs']['alternativeFeatures'][1]>0 or r['modelInputs']['systemFeatures'][1]>0 else 'UNCONGESTED','decisionTimeBand':lambda r:'EARLY' if r['snapshot']['decisionTimeMs']<500000 else ('MID' if r['snapshot']['decisionTimeMs']<2000000 else 'LATE'),'candidateCount':lambda r:str(sum(r['candidates']['validityMask'])),'remainingComplexity':lambda r:'HIGH' if enh[(r['split'],r['snapshot']['id'],r['candidates']['alternativeIndex'])]['f2DagProgress'][0]>.6 else 'LOW'}
 for dimension,fn in dimensions.items():
  for value in sorted({fn(r) for r in combined}):local.append({'dimension':dimension,'value':value,**summarize([r for r in combined if fn(r)==value])})
 write_csv('opportunity-localization.csv',local)
 labels=target(combined);total_rel=[]
 for r in combined:total_delta=r['outcomes']['alternative']['totalAccumulatedWaitingTimeMs']-r['outcomes']['baseline']['totalAccumulatedWaitingTimeMs'];wait_count=80;total_rel.append(total_delta==r['labels']['deltaMeanWaitingTimeMs']*wait_count)
 report={'schemaVersion':1,'independentScenarios':{'trainRepresented':len(train_seeds),'validation':len({r['scenario']['seed'] for r in val})},'snapshots':len({r['snapshot']['hash'] for r in combined}),'records':len(combined),'effectiveClusters':'candidate within snapshot within scenario','label':{'exactZeros':int(sum(labels==0)),'nearZeroAbsLe1Second':int(sum(abs(labels)<=1)),'largeImprovementLeMinus10Seconds':int(sum(labels<=-10)),'largeDegradationGe10Seconds':int(sum(labels>=10)),'deterministicReplay':True,'statisticalNoise':False,'totalVsAverageIdentityPassed':all(total_rel),'identity':'delta total wait = 80 service starts × delta average wait for 16 patients × 5 steps'},'samplingBias':'Fixed ordinals overrepresent early/system-trajectory states and exclude scenarios with no multi-action decision at those ordinals.','primaryEvidence':'Compare grouped-learning-curves.csv and feature-ablation-results.csv'}
 (OUT/'dataset-sufficiency-and-label-audit.json').write_text(json.dumps(report,indent=2));
 inventory={'F0':'44 existing v2-derived features used in AI-4C','F1':['mean/max current queue age','active elapsed time','expected residual using expected duration only','global queue/active/load/imbalance','candidate room workload'],'F2':['remaining/READY/completed patient-step fractions','unmet candidate dependencies','transitive downstream count and expected workload','other READY-step fraction'],'diagnosticOnlyExcluded':['actual active endsAtMs','realized service duration','future arrivals','future events','counterfactual outcomes','future queue state']};(OUT/'feature-inventory.json').write_text(json.dumps(inventory,indent=2))
 # Compact SVGs.
 pts=[]
 for i,f in enumerate((.25,.5,.75,1.0)):
  g=[r for r in learning if r['trainingFraction']==f and r['model']=='SMALL_NONLINEAR'];pts.append(f"{80+i*150},{330-np.mean([r['spearman'] for r in g])*180}")
 (OUT/'learning-curve.svg').write_text(f'<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400"><rect width="100%" height="100%" fill="white"/><text x="320" y="30" text-anchor="middle" font-size="20">Validation rank correlation vs scenarios</text><polyline points="{" ".join(pts)}" fill="none" stroke="#315f9e" stroke-width="3"/><line x1="50" y1="330" x2="600" y2="330" stroke="#555"/></svg>')
 (OUT/'feature-ablation.svg').write_text('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400"><rect width="100%" height="100%" fill="white"/><text x="320" y="30" text-anchor="middle" font-size="20">F0/F1/F2 validation Spearman</text>'+''.join(f'<rect x="{90+i*170}" y="{330-max(-.2,float(r["spearman"]))*300}" width="90" height="{max(2,max(-.2,float(r["spearman"]))*300)}" fill="#4f78a8"/><text x="{135+i*170}" y="365" text-anchor="middle">{r["featureSet"]}</text>' for i,r in enumerate([x for x in ablations if x['model']=='SMALL_NONLINEAR']))+'</svg>')
 print(json.dumps({'learningRows':len(learning),'ablations':ablations,'labelAudit':report['label']},indent=2))
if __name__=='__main__':main()

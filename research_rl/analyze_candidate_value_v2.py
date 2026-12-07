"""Package the stopped-at-supervised-gate AI-4C.3 experiment."""
from pathlib import Path
from collections import defaultdict
import csv,hashlib,json
import numpy as np
ROOT=Path(__file__).resolve().parents[1];DATA=ROOT/'research_rl/artifacts/counterfactual-learning-v2';OUT=ROOT/'research_rl/artifacts/candidate-value-v2';CFG=ROOT/'research_rl/candidate-value-v2-config.json'
def load(name):return [json.loads(x) for x in (DATA/name).read_text().splitlines() if x]
def dump(name,x):(OUT/name).write_text(json.dumps(x,indent=2)+'\n')
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
train=load('train.jsonl');val=load('validation.jsonl');allrows=train+val
dump('experiment-configuration.json',json.loads(CFG.read_text()))
dimensions={'workflow':lambda r:r['scenario']['workflow'],'processingProfile':lambda r:r['scenario']['processingProfile'],'episodeProgress':lambda r:r['snapshot']['episodeProgressStratum'],'congestion':lambda r:r['snapshot']['congestionStratum'],'candidateCount':lambda r:str(r['candidates']['validCandidateCount']),'immediateEtaDirection':lambda r:'HIGHER' if r['diagnostics']['immediateEtaDeltaMs']>0 else ('LOWER' if r['diagnostics']['immediateEtaDeltaMs']<0 else 'EQUAL'),'actionType':lambda r:r['diagnostics']['actionType']}
dist=[]
for dim,fn in dimensions.items():
 for value in sorted({fn(r) for r in allrows}):
  g=[r for r in allrows if fn(r)==value];y=np.asarray([r['labels']['deltaMeanWaitingTimeMs']/1000 for r in g]);dist.append({'dimension':dim,'value':value,'scenarioClusters':len({r['scenario']['seed'] for r in g}),'snapshots':len({r['snapshot']['hash'] for r in g}),'records':len(g),'meanDeltaSeconds':float(y.mean()),'improved':int(sum(y<0)),'degraded':int(sum(y>0)),'tied':int(sum(y==0))})
with (OUT/'target-distribution.csv').open('w',newline='') as f:w=csv.DictWriter(f,fieldnames=list(dist[0]));w.writeheader();w.writerows(dist)
model=json.loads((OUT/'model-comparison.json').read_text());attempts=model['attempts']
with (OUT/'model-comparison.csv').open('w',newline='') as f:
 fields=['family','featureVariant','trainingSeed','maeSeconds','rmseSeconds','spearman','pairwiseRankingAccuracy','topActionSelectionAccuracy','improvementPrecision','improvementRecall','predictedImproved','falsePositiveCount'];w=csv.DictWriter(f,fieldnames=fields);w.writeheader();w.writerows([{k:a[k] for k in fields} for a in attempts])
y=np.asarray([r['labels']['deltaMeanWaitingTimeMs']/1000 for r in val]);eta=np.asarray([r['diagnostics']['immediateEtaDeltaMs']/1000 for r in val]);zero=np.zeros(len(y))
def score(p):
 tp=sum((p<0)&(y<0));fp=sum((p<0)&(y>=0));fn=sum((p>=0)&(y<0));return {'maeSeconds':float(np.mean(abs(p-y))),'rmseSeconds':float(np.sqrt(np.mean((p-y)**2))),'improvementPrecision':float(tp/max(1,tp+fp)),'improvementRecall':float(tp/max(1,tp+fn))}
historical=json.loads((ROOT/'research_rl/artifacts/counterfactual-learning-v1/prediction-evaluation.json').read_text())['validation']
dump('baseline-comparison.json',{'alwaysSystem':{'routingDeltaSeconds':0,'note':'No alternative selection.'},'zeroDeltaPredictor':score(zero),'immediateEtaDifference':score(eta),'historicalCandidateValueV1':historical,'comparisonCaveat':'Historical v1 used a different, smaller validation dataset.'})
pred=[r for r in json.loads((OUT/'supervised-validation-predictions.json').read_text()) if r['family']=='M0_RIDGE' and r['featureVariant']=='F0' and r['trainingSeed']==5200001];p=np.asarray([r['predictedDeltaSeconds'] for r in pred]);edges=np.quantile(p,[0,.2,.4,.6,.8,1]);cal=[]
error_dimensions={'workflow':lambda r:r['scenario']['workflow'],'processingProfile':lambda r:r['scenario']['processingProfile'],'congestion':lambda r:r['snapshot']['congestionStratum'],'decisionTime':lambda r:r['snapshot']['episodeProgressStratum'],'actionType':lambda r:r['diagnostics']['actionType']};error_rows=[]
for dim,fn in error_dimensions.items():
 for value in sorted({fn(r) for r in val}):
  ids=[i for i,r in enumerate(val) if fn(r)==value];e=p[ids]-y[ids];error_rows.append({'dimension':dim,'value':value,'scenarioClusters':len({val[i]['scenario']['seed'] for i in ids}),'records':len(ids),'maeSeconds':float(np.mean(abs(e))),'rmseSeconds':float(np.sqrt(np.mean(e*e))),'biasSeconds':float(np.mean(e))})
with (OUT/'validation-error-strata.csv').open('w',newline='') as f:w=csv.DictWriter(f,fieldnames=list(error_rows[0]));w.writeheader();w.writerows(error_rows)
for i in range(5):
 mask=(p>=edges[i])&(p<(edges[i+1]) if i<4 else p<=edges[i+1]);cal.append({'bin':i+1,'records':int(mask.sum()),'predictedMeanSeconds':float(p[mask].mean()),'actualMeanSeconds':float(y[mask].mean()),'actualImprovementFrequency':float(np.mean(y[mask]<0))})
with (OUT/'calibration.csv').open('w',newline='') as f:w=csv.DictWriter(f,fieldnames=list(cal[0]));w.writeheader();w.writerows(cal)
dump('preprocessing-and-calibration.json',{'standardization':'Training split only; parameters embedded in selected-checkpoint.pt','pairwiseCalibration':'Training-only affine score-to-seconds mapping','diagnosticBestCalibrationBins':cal,'noValidationFit':True})
notrun={'status':'NOT_EXECUTED','reason':'Predeclared supervised learning gate failed; downstream execution prohibited.','scenarioSimulations':0}
dump('closed-loop-development-results.json',notrun);dump('closed-loop-confirmation-results.json',notrun);dump('policy-decision-logs.json',{'status':'NOT_EXECUTED','decisions':[]});dump('holdout-results.json',{'status':'UNTOUCHED','scenariosExecuted':0,'outcomesInspected':0,'labelsGenerated':0});dump('paired-statistical-comparisons.json',{'status':'NOT_EXECUTED','reason':'No closed-loop evaluation after supervised gate failure.'})
best=max(attempts,key=lambda a:a['pairwiseRankingAccuracy']);variation=[]
for family in sorted({a['family'] for a in attempts}):
 for feature in ('F0','F1','F2'):
  g=[a for a in attempts if a['family']==family and a['featureVariant']==feature];variation.append({'family':family,'featureVariant':feature,'spearmanMean':float(np.mean([a['spearman'] for a in g])),'spearmanStd':float(np.std([a['spearman'] for a in g],ddof=1)),'pairwiseMean':float(np.mean([a['pairwiseRankingAccuracy'] for a in g])),'pairwiseStd':float(np.std([a['pairwiseRankingAccuracy'] for a in g],ddof=1))})
dump('scenario-cluster-confidence-intervals.json',{'attemptIntervals':[{k:a[k] for k in ('family','featureVariant','trainingSeed','spearman95PctCI')} for a in attempts],'trainingSeedVariation':variation,'clusterUnit':'scenario seed'})
dump('reproducibility-metadata.json',{'configSha256':sha(CFG),'trainingSha256':sha(DATA/'train.jsonl'),'validationSha256':sha(DATA/'validation.jsonl'),'trainingSeeds':[5200001,5200002,5200003],'torchDeterministicAlgorithms':True,'attemptCount':len(attempts),'selectedCheckpointSha256':sha(OUT/'selected-checkpoint.pt'),'holdoutUsed':False,'frozenSeedsUsed':False})
bars=[]
for i,a in enumerate(sorted(attempts,key=lambda x:x['pairwiseRankingAccuracy'],reverse=True)[:9]):
 h=a['pairwiseRankingAccuracy']*300;bars.append(f'<rect x="{45+i*70}" y="{350-h}" width="45" height="{h}" fill="#406a9f"/><text x="{67+i*70}" y="370" text-anchor="middle" font-size="9">{a["family"][0:2]}-{a["featureVariant"]}</text>')
(OUT/'model-ranking-comparison.svg').write_text('<svg xmlns="http://www.w3.org/2000/svg" width="700" height="400"><rect width="100%" height="100%" fill="white"/><text x="350" y="25" text-anchor="middle">Validation pairwise ranking accuracy</text>'+''.join(bars)+'</svg>')
pts=' '.join(f'{80+i*130},{330-(x["actualImprovementFrequency"]*260)}' for i,x in enumerate(cal));(OUT/'calibration.svg').write_text(f'<svg xmlns="http://www.w3.org/2000/svg" width="650" height="400"><rect width="100%" height="100%" fill="white"/><text x="325" y="25" text-anchor="middle">Actual improvement frequency by prediction bin</text><polyline points="{pts}" fill="none" stroke="#9b4b35" stroke-width="3"/></svg>')
checks={p.name:sha(p) for p in OUT.iterdir() if p.is_file() and p.name!='artifact-checksums.json'};dump('artifact-checksums.json',checks)
print(json.dumps({'attempts':len(attempts),'bestPairwise':{k:best[k] for k in ('family','featureVariant','trainingSeed','pairwiseRankingAccuracy','spearman')},'verdict':'LEARNING_FAILED'},indent=2))

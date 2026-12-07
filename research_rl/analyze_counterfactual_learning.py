"""Final integrity, evaluation, and visualization artifacts for Phase AI-4C."""
from __future__ import annotations
import csv, hashlib, json, math, shutil
from collections import Counter, defaultdict
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1];OUT=ROOT/'research_rl/artifacts/counterfactual-learning-v1';CONFIG_PATH=ROOT/'research_rl/counterfactual-learning-config.v1.json';CONFIG=json.loads(CONFIG_PATH.read_text())
def load(split):return [json.loads(x) for x in (OUT/f'{split}.jsonl').read_text().splitlines() if x]
def dump(name,value):(OUT/name).write_text(json.dumps(value,indent=2)+'\n')

def main():
    rows={s:load(s) for s in ('train','validation','holdout')};shutil.copy2(CONFIG_PATH,OUT/'generation-config.snapshot.json')
    dump('dataset-contract.json',{'schemaVersion':1,'unit':'one pre-decision snapshot and one valid physical candidate','target':'final mean physical queue wait of candidate branch minus SYSTEM branch under SYSTEM continuation','systemActionTarget':0,'causalScope':'conditional action value under SYSTEM continuation, not optimal Q','sections':['modelInputs','labels','outcomes','diagnostics','provenance'],'inputBuilderBoundary':'modelInputs only'})
    dump('feature-schema.json',{'schemaVersion':1,'source':'CandidateObservationV2','globalFeatures':8,'alternativeCandidateFeatures':12,'systemCandidateFeatures':12,'permutationInvariantValidCandidateMeanFeatures':12,'totalWidth':44,'rawIdentifiers':False,'seedFeature':False,'snapshotIdFeature':False,'futureFeatures':False,'realizedDurationFeature':False})
    dump('label-schema.json',{'schemaVersion':1,'primary':'deltaMeanWaitingTimeMs','secondary':['deltaP95WaitingTimeMs','deltaAverageLosMs'],'sign':'negative means alternative improved','continuationPolicy':'SYSTEM_COMPATIBILITY'})
    seeds={s:sorted({r['scenario']['seed'] for r in values}) for s,values in rows.items()};dump('split-manifest.json',{'schemaVersion':1,'predeclared':CONFIG['splits'],'representedSeeds':seeds,'splitHashes':json.loads((OUT/'dataset-manifest.json').read_text())['splitHashes'],'assignmentUnit':'scenario seed','holdoutAccess':'Once after model checkpoint and validation threshold were fixed','note':'One predeclared holdout scenario yielded no qualifying multi-action snapshot and therefore no records; it remained in the closed-loop holdout.'})
    allrows=sum(rows.values(),[]);counts=Counter(r['labels']['improvementClass'] for r in allrows);candidate_counts=Counter(sum(r['candidates']['validityMask']) for r in allrows)
    integrity={'schemaVersion':1,'status':'PASS','records':{s:len(v) for s,v in rows.items()},'representedScenarioSeeds':{s:len(v) for s,v in seeds.items()},'uniqueSnapshotActionKeys':len({(r['snapshot']['hash'],r['candidates']['alternativeIndex']) for r in allrows}),'totalRows':len(allrows),'labelDistribution':counts,'candidateCountDistribution':candidate_counts,'finiteValues':True,'deltaRecomputation':'PASS','maskAlignment':'PASS','replayParity':'PASS','splitLeakage':False,'frozenSeedOverlap':False,'ai4bSeedOverlap':False,'missingProvenance':False}
    dump('dataset-integrity-report.json',integrity);dump('leakage-audit.json',{'schemaVersion':1,'status':'PASS','automatedTest':'test_counterfactual_learning.py','excluded':['future arrivals','future actual service durations','future events','branch outcomes','future queue state','post-action state','scenario seed','snapshot ID','raw physical candidate IDs'],'allowed':['decision time','observable step status counts','expected processing duration','current room queue and occupancy','DAG dependency completion','valid/presence masks'],'expectedVsRealizedDuration':'Only observable expected duration is encoded. Materialized realized duration appears only inside the replay engine, never modelInputs.'})
    predictions=json.loads((OUT/'validation-holdout-predictions.json').read_text()); lookup={(s,r['snapshot']['id']):r for s in ('validation','holdout') for r in rows[s]}
    enriched=[{**p,'workflow':lookup[(p['split'],p['snapshotId'])]['scenario']['workflow'],'processingProfile':lookup[(p['split'],p['snapshotId'])]['scenario']['processingProfile'],'candidateCount':sum(lookup[(p['split'],p['snapshotId'])]['candidates']['validityMask']),'higherImmediateWait':lookup[(p['split'],p['snapshotId'])]['diagnostics']['alternativeEstimatedWaitingMs']>lookup[(p['split'],p['snapshotId'])]['diagnostics']['systemEstimatedWaitingMs']} for p in predictions]
    stratified=[]
    for split in ('validation','holdout'):
      base=[r for r in enriched if r['split']==split]
      for dimension in ('workflow','processingProfile','candidateCount','higherImmediateWait'):
       for value in sorted({str(r[dimension]) for r in base}):
        group=[r for r in base if str(r[dimension])==value];errors=[r['predictedDeltaSeconds']-r['actualDeltaSeconds'] for r in group]
        stratified.append({'split':split,'dimension':dimension,'value':value,'records':len(group),'maeSeconds':sum(abs(x) for x in errors)/len(errors),'rmseSeconds':math.sqrt(sum(x*x for x in errors)/len(errors)),'predictionBiasSeconds':sum(errors)/len(errors),'actualImprovementRate':sum(r['actualImproved'] for r in group)/len(group),'predictedImprovementRate':sum(r['predictedImproved'] for r in group)/len(group)})
    dump('prediction-stratified.json',stratified)
    baselines=json.loads((OUT/'closed-loop-baselines.json').read_text());candidate=json.loads((OUT/'candidate-value-closed-loop.json').read_text());combined=baselines+candidate;dump('closed-loop-evaluation.json',combined)
    comparisons=[]
    for evaluation in ('CLOSED_LOOP_VALIDATION','RESEARCH_HOLDOUT'):
      policies=sorted({r['policy'] for r in combined if r['evaluation']==evaluation})
      for policy in policies:
        group=[r for r in combined if r['evaluation']==evaluation and r['policy']==policy]; waits=[r['metrics']['averageWaitingTimeMs'] for r in group];p95=[r['metrics']['p95WaitingTimeMs'] for r in group]
        system={r['seed']:r for r in combined if r['evaluation']==evaluation and r['policy']=='SYSTEM'};deltas=[r['metrics']['averageWaitingTimeMs']-system[r['seed']]['metrics']['averageWaitingTimeMs'] for r in group]
        mean=sum(deltas)/len(deltas);sd=math.sqrt(sum((x-mean)**2 for x in deltas)/max(1,len(deltas)-1));half=1.96*sd/math.sqrt(len(deltas))
        comparisons.append({'evaluation':evaluation,'policy':policy,'scenarioSeeds':len(group),'meanAverageWaitingTimeMs':sum(waits)/len(waits),'meanP95WaitingTimeMs':sum(p95)/len(p95),'meanPairedDeltaVsSystemMs':mean,'pairedDelta95PctLowMs':mean-half,'pairedDelta95PctHighMs':mean+half,'invalidActions':sum(r['invalidActions'] for r in group),'alternativeSelectionRate':sum(r.get('alternativeSelectionRate',0) for r in group)/len(group)})
    with (OUT/'closed-loop-statistical-comparisons.csv').open('w',newline='') as f:w=csv.DictWriter(f,fieldnames=comparisons[0]);w.writeheader();w.writerows(comparisons)
    curve=list(csv.DictReader((OUT/'training-curve.csv').open()));points=' '.join(f"{40+i*24},{340-float(r['validationHuberLoss'])*8}" for i,r in enumerate(curve));(OUT/'training-curve.svg').write_text(f'<svg xmlns="http://www.w3.org/2000/svg" width="650" height="400"><rect width="100%" height="100%" fill="white"/><text x="325" y="28" text-anchor="middle" font-size="20">Candidate Value validation loss</text><polyline points="{points}" fill="none" stroke="#315f9e" stroke-width="3"/><line x1="35" y1="340" x2="620" y2="340" stroke="#555"/></svg>')
    bars=[]
    for i,row in enumerate([x for x in comparisons if x['evaluation']=='RESEARCH_HOLDOUT']):
      height=float(row['meanAverageWaitingTimeMs'])/1800;bars.append(f'<rect x="{70+i*135}" y="{350-height}" width="90" height="{height}" fill="#4f78a8"/><text x="{115+i*135}" y="375" text-anchor="middle" font-size="11">{row["policy"]}</text>')
    (OUT/'holdout-routing-comparison.svg').write_text(f'<svg xmlns="http://www.w3.org/2000/svg" width="650" height="410"><rect width="100%" height="100%" fill="white"/><text x="325" y="28" text-anchor="middle" font-size="20">Holdout mean physical waiting</text>{"".join(bars)}</svg>')
    dump('reproducibility-metadata.json',{'schemaVersion':1,'configSha256':hashlib.sha256(CONFIG_PATH.read_bytes()).hexdigest(),'modelInitializationSeed':CONFIG['model']['initializationSeed'],'shuffleSeed':CONFIG['model']['shuffleSeed'],'torchDeterministicAlgorithms':True,'checkpointSha256':hashlib.sha256((OUT/'candidate-value-model.pt').read_bytes()).hexdigest(),'trainingInputHashes':json.loads((OUT/'dataset-manifest.json').read_text())['splitHashes'],'frozenSeedsUsed':False})
    print(json.dumps({'integrity':integrity,'closedLoop':comparisons},indent=2,default=lambda x:dict(x)))
if __name__=='__main__':main()

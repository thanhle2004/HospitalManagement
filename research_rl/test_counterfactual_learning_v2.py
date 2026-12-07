from __future__ import annotations
import json,math
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];OUT=ROOT/'research_rl/artifacts/counterfactual-learning-v2';CFG=json.loads((ROOT/'research_rl/counterfactual-learning-config.v2.json').read_text())
def load(split):return [json.loads(x) for x in (OUT/f'{split}.jsonl').read_text().splitlines() if x]
def test_split_history_frozen_and_untouched_holdout_isolation():
    train,val=set(CFG['splits']['train']['seeds']),set(CFG['splits']['validation']['seeds']);hold=set(CFG['splits']['holdout']['seeds']);historical=set(sum(CFG['historicalExcludedSeedSets'].values(),[]));frozen=set(range(20261001,20261031));assert len(train)==120 and len(val)==40 and len(hold)==40;assert train.isdisjoint(val|hold|historical|frozen);assert val.isdisjoint(hold|historical|frozen);assert hold.isdisjoint(historical|frozen);assert not list((OUT/'scenario-shards').glob('holdout-*.json'));assert not (OUT/'holdout.jsonl').exists()
def test_unique_keys_masks_features_and_provenance():
    rows=load('train')+load('validation');keys=[]
    for r in rows:
        c=r['candidates'];keys.append((r['snapshot']['hash'],c['alternativeIndex']));assert c['validityMask'][c['alternativeIndex']]==1;assert len(r['modelInputs']['F0']['globalFeatures'])==8 and len(r['modelInputs']['F0']['alternativeFeatures'])==12;assert len(r['modelInputs']['F1'])==9 and len(r['modelInputs']['F2'])==8;assert r['diagnostics']['replayParityStatus']=='PASS';assert r['provenance']['generatorVersion']==2;assert all(math.isfinite(v) for values in [r['modelInputs']['F0']['globalFeatures'],r['modelInputs']['F0']['alternativeFeatures'],r['modelInputs']['F1'],r['modelInputs']['F2']] for v in values)
    assert len(keys)==len(set(keys))
def test_exact_deltas_completion_and_actual_metric_denominator():
    for r in load('train')+load('validation'):
        b,a=r['outcomes']['baseline'],r['outcomes']['alternative'];labels=r['labels'];assert b['completedPatientCount']==a['completedPatientCount']==CFG['patientCount'];assert labels['deltaMeanWaitingTimeMs']==a['averageWaitingTimeMs']-b['averageWaitingTimeMs'];assert labels['deltaTotalWaitingTimeMs']==a['totalAccumulatedWaitingTimeMs']-b['totalAccumulatedWaitingTimeMs'];assert b['waitingObservationCount']==a['waitingObservationCount'];assert labels['deltaTotalWaitingTimeMs']==labels['deltaMeanWaitingTimeMs']*b['waitingObservationCount']
def test_sampling_and_resume_are_label_independent_and_reproducible():
    integrity=json.loads((OUT/'dataset-integrity-report.json').read_text());resume=json.loads((OUT/'reproducibility-checks.json').read_text());assert integrity['status']=='PASS';assert integrity['samplingLabelIndependent'].startswith('Verified');assert resume['status']=='PASS' and resume['byteIdenticalMergedArtifactsAfterNoOpResume']

from __future__ import annotations
import hashlib, json, math
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]; OUT=ROOT/'research_rl/artifacts/counterfactual-learning-v1'

def load(split): return [json.loads(line) for line in (OUT/f'{split}.jsonl').read_text().splitlines() if line]

def test_split_seed_isolation_and_frozen_exclusion():
    groups={s:{r['scenario']['seed'] for r in load(s)} for s in ('train','validation','holdout')}
    assert groups['train'].isdisjoint(groups['validation']|groups['holdout'])
    assert groups['validation'].isdisjoint(groups['holdout'])
    assert set(range(20261001,20261031)).isdisjoint(set.union(*groups.values()))
    assert set(range(440201,440213)).isdisjoint(set.union(*groups.values()))

def test_model_inputs_have_exact_leakage_audited_schema():
    allowed={'globalFeatures','alternativeFeatures','systemFeatures','validCandidateMeanFeatures'}
    forbidden=('seed','snapshot','outcome','label','future','durationms','candidateid','roomid','stepid')
    for split in ('train','validation','holdout'):
        for row in load(split):
            assert set(row['modelInputs'])==allowed
            assert not any(token in json.dumps(row['modelInputs']).lower() for token in forbidden)
            values=sum(row['modelInputs'].values(),[])
            assert len(values)==44 and all(math.isfinite(value) for value in values)

def test_unique_keys_masks_deltas_and_provenance():
    seen=set()
    for split in ('train','validation','holdout'):
        for row in load(split):
            key=(row['snapshot']['hash'],row['candidates']['alternativeIndex']); assert key not in seen; seen.add(key)
            c=row['candidates']; assert c['presenceMask'][c['alternativeIndex']]==1 and c['validityMask'][c['alternativeIndex']]==1
            expected=row['outcomes']['alternative']['averageWaitingTimeMs']-row['outcomes']['baseline']['averageWaitingTimeMs']
            assert row['labels']['deltaMeanWaitingTimeMs']==expected
            assert row['diagnostics']['replayParityStatus']=='PASS' and row['provenance']['configHash']

def test_manifest_hashes_match_immutable_split_files():
    manifest=json.loads((OUT/'dataset-manifest.json').read_text())
    for split,expected in manifest['splitHashes'].items():
        assert hashlib.sha256((OUT/f'{split}.jsonl').read_bytes()).hexdigest()==expected

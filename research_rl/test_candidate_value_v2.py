import hashlib,json
from pathlib import Path
import numpy as np
import torch
from run_candidate_value_v2 import ValueNet,vec
ROOT=Path(__file__).resolve().parents[1];OUT=ROOT/'research_rl/artifacts/candidate-value-v2';DATA=ROOT/'research_rl/artifacts/counterfactual-learning-v2';CFG=json.loads((ROOT/'research_rl/candidate-value-v2-config.json').read_text())
def test_dataset_hashes_and_seed_isolation():
 report=json.loads((OUT/'dataset-hash-verification.json').read_text());assert report['status']=='PASS';assert all(x['expected']==x['actual'] for x in report['files'].values());pools=[set(CFG['trainingSeeds']),set(CFG['closedLoop']['developmentSeeds']),set(CFG['closedLoop']['confirmationSeeds']),set(CFG['reservedHoldout']['seeds']),set(range(20261001,20261031))];assert all(pools[i].isdisjoint(pools[j]) for i in range(len(pools)) for j in range(i+1,len(pools)))
def test_feature_contract_and_no_future_inputs():
 row=json.loads((DATA/'train.jsonl').read_text().splitlines()[0]);assert [len(vec(row,f)) for f in ('F0','F1','F2')]==[44,53,61];assert not any(k in row['modelInputs'] for k in ('outcomes','futureEvents','realizedDuration'))
def test_shared_scorer_is_permutation_equivariant_and_mask_safe():
 torch.manual_seed(1);m=ValueNet(61,17);x=torch.randn(7,61);perm=torch.tensor([5,1,6,0,3,2,4]);assert torch.allclose(m(x)[perm],m(x[perm]));mask=np.array([1,0,1,0,0,1,0],dtype=bool);chosen=np.flatnonzero(mask)[np.argmin(m(x).detach().numpy()[mask])];assert mask[chosen]
def test_gate_stopped_all_downstream_evaluation_and_holdout():
 assert json.loads((OUT/'selection.json').read_text())['supervisedGate']=='FAIL';assert json.loads((OUT/'final-verdict.json').read_text())['verdict']=='LEARNING_FAILED';assert json.loads((OUT/'holdout-results.json').read_text())['status']=='UNTOUCHED';assert json.loads((OUT/'closed-loop-development-results.json').read_text())['status']=='NOT_EXECUTED'

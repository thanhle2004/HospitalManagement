import json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];OUT=ROOT/'research_rl/artifacts/heuristic-routing-v1';CFG=json.loads((ROOT/'research_rl/heuristic-routing-config.v1.json').read_text())
def test_frozen_allocation_and_seed_isolation():
 assert len(CFG['cellOrder'])==12 and len(CFG['developmentSeeds'])==36 and len(CFG['confirmationSeeds'])==60;dev=set(CFG['developmentSeeds']);con=set(CFG['confirmationSeeds']);hold=set(range(5002001,5002041));frozen=set(range(20261001,20261031));assert dev.isdisjoint(con|hold|frozen) and con.isdisjoint(hold|frozen)
def test_exact_development_budget_and_completion():
 rows=[json.loads(x) for x in (OUT/'development-raw-results.jsonl').read_text().splitlines()];assert len(rows)==180;assert len({(r['seed'],r['strategy']) for r in rows})==180;assert all(r['invalidActions']==0 and r['metrics']['completedPatientCount']==100 and r['completedWaitingObservations']==500 for r in rows)
def test_gate_prevents_confirmation():
 decision=json.loads((OUT/'development-selection-decision.json').read_text());verdict=json.loads((OUT/'final-verdict.json').read_text());assert decision['status']=='NO_ELIGIBLE_HEURISTIC';assert verdict['verdict']=='NO_HEURISTIC_IMPROVEMENT';assert not (OUT/'confirmation-raw-results.jsonl').exists();assert not (OUT/'selected-heuristic-manifest.json').exists()
def test_system_pairing_and_scenario_identity():
 rows=[json.loads(x) for x in (OUT/'development-raw-results.jsonl').read_text().splitlines()];by={}
 for r in rows:by.setdefault(r['seed'],[]).append(r)
 assert len(by)==36 and all(len(v)==5 for v in by.values());assert all(len({r['scenarioHash'] for r in v})==1 and len({r['scenarioId'] for r in v})==1 for v in by.values())

import csv,json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];OUT=ROOT/'research_rl/artifacts/routing-strategy-redesign-v1'
def test_verdict_and_no_execution():
 r=json.loads((OUT/'recommended-primary-strategy.json').read_text());m=json.loads((OUT/'reproducibility-metadata.json').read_text());assert r['verdict']=='HEURISTIC-FIRST RECOMMENDED';assert m['simulationsExecuted']==0 and m['modelsTrained']==0 and not m['reservedHoldoutUsed'] and not m['frozenSeedsUsed']
def test_ai5b_seed_isolation_and_budget():
 p=json.loads((OUT/'ai-5b-predeclared-experiment-proposal.json').read_text());dev=set(p['scenarioPopulation']['developmentSeeds']);con=set(p['scenarioPopulation']['confirmationSeeds']);hold=set(range(5002001,5002041));frozen=set(range(20261001,20261031));assert len(dev)==36 and len(con)==60 and dev.isdisjoint(con|hold|frozen) and con.isdisjoint(hold|frozen);assert p['computeBudget']['maximumTotalRuns']==300
def test_evidence_classifications_and_target_types():
 with (OUT/'research-evidence-matrix.csv').open() as f:classes={r['classification'] for r in csv.DictReader(f)}
 targets=json.loads((OUT/'short-horizon-target-specifications.json').read_text());assert {'VERIFIED','UNSUPPORTED_HYPOTHESIS','KNOWN_LIMITATION'}<=classes;assert {'FUTURE_OUTCOME','DETERMINISTIC_HEURISTIC','CURRENT_OBSERVABLE'}=={t['type'] for t in targets}
def test_heuristics_are_masked_and_deterministically_tied():
 h=json.loads((OUT/'heuristic-candidate-definitions.json').read_text());assert len(h)==7;assert all('valid' in x['mask'].lower() for x in h);assert all(x['tieBreak'] for x in h)

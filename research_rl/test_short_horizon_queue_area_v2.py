import hashlib,json,unittest
from pathlib import Path
R=Path(__file__).resolve().parents[1];P=R/'research_rl/short-horizon-queue-area-config.v2.json';C=json.loads(P.read_text());O=R/C['artifactPath']
class TestCorrectedQueueArea(unittest.TestCase):
 def test_independent_frozen_design_and_budget(self):
  seeds=set(C['scenarioSeeds']);self.assertEqual((len(seeds),len(C['cellOrder'])),(48,12));self.assertTrue(seeds.isdisjoint(range(5300001,5300049)));self.assertTrue(seeds.isdisjoint(range(20261001,20261031)));self.assertTrue(seeds.isdisjoint(range(5002001,5002041)));self.assertEqual(C['budgets']['maximumReplayBranches'],48*4*(1+1+3))
 def test_checksum_completeness_and_accounting(self):
  checksum=(O/'config-checksum.sha256').read_text().split()[0];self.assertEqual(checksum,hashlib.sha256(P.read_bytes()).hexdigest());gate=json.loads((O/'completeness-gate.json').read_text());acct=json.loads((O/'replay-branch-accounting.json').read_text());self.assertEqual(gate['status'],'PASS');self.assertEqual((gate['completedScenarios'],gate['invalidActions'],gate['missingRecords']),(48,0,0));self.assertEqual(acct['totalBranches'],acct['baselineBranches']+acct['parityBranches']+acct['alternativeBranches']);self.assertLessEqual(acct['totalBranches'],acct['maximumBranches'])
 def test_records_have_paired_system_and_no_leakage(self):
  rows=[json.loads(x) for x in (O/'raw-counterfactual-records.jsonl').read_text().splitlines()];groups={}
  for r in rows:groups.setdefault((r['scenario']['seed'],r['snapshot']['id']),[]).append(r)
  self.assertEqual(len(groups),177);self.assertTrue(all(sum(r['candidate']['actionType']=='SYSTEM' for r in rs)==1 for rs in groups.values()));self.assertTrue(all(r['integrity']['futureUsedOnlyForLabels'] and r['integrity']['invalidActions']==0 for r in rows))
if __name__=='__main__':unittest.main()

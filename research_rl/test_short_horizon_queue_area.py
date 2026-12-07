import json, unittest
from pathlib import Path
R=Path(__file__).resolve().parents[1]; C=json.loads((R/'research_rl/short-horizon-queue-area-config.v1.json').read_text())
class TestShortHorizon(unittest.TestCase):
 def test_frozen_design(self):
  s=C['scenarioSeeds'];self.assertEqual((len(s),len(set(s)),len(C['cellOrder'])),(48,48,12));self.assertTrue(set(s).isdisjoint(range(20261001,20261031)));self.assertTrue(set(s).isdisjoint(range(5002001,5002041)));self.assertEqual(C['horizonsSeconds'],[300,600,1200])
 def test_artifact_integrity(self):
  if not (R/C['artifactPath']).exists():self.skipTest('experiment not generated')
  o=R/C['artifactPath']; integ=json.loads((o/'replay-integrity.json').read_text());self.assertEqual(integ['status'],'INCOMPLETE');self.assertEqual(integ['verdict'],'EXPERIMENT FAILED');self.assertLessEqual(integ['completedBranches'],C['budgets']['maximumReplayBranches']);rows=[json.loads(x) for x in (o/'raw-counterfactual-records.partial.jsonl').read_text().splitlines()];self.assertTrue(all(r['integrity']['futureUsedOnlyForLabels'] and not r['integrity']['invalidActions'] for r in rows))
if __name__=='__main__':unittest.main()

import hashlib,json,unittest
from pathlib import Path
R=Path(__file__).resolve().parents[1];P=R/'research_rl/hospital-lookahead-config.v1.json';C=json.loads(P.read_text());O=R/C['artifactPath']
class TestLookahead(unittest.TestCase):
 def test_seed_isolation_and_budget(self):
  s=set(C['developmentSeeds']+C['confirmationSeeds']);self.assertEqual(len(s),60);self.assertTrue(s.isdisjoint(range(20261001,20261031)));self.assertTrue(s.isdisjoint(range(5002001,5002041)));self.assertTrue(s.isdisjoint(range(5300001,5300049)));self.assertTrue(s.isdisjoint(range(5400001,5400049)));self.assertEqual(C['budgets']['developmentFullRuns'],72)
 def test_integrity_and_confirmation_stop(self):
  d=json.loads((O/'development-integrity.json').read_text());x=json.loads((O/'selection-decision.json').read_text());self.assertEqual((d['status'],d['runs'],d['invalidActions']),('PASS',72,0));self.assertEqual(x['status'],'NO_SELECTION');self.assertFalse((O/'confirmation-results.jsonl').exists())
 def test_config_checksum(self):self.assertEqual((O/'config-checksum.sha256').read_text().split()[0],hashlib.sha256(P.read_bytes()).hexdigest())
if __name__=='__main__':unittest.main()

import ast
import math
import unittest
from pathlib import Path
import analysis as a

def independent_p(t,df=29):
    # Independent tail integration after u=sqrt(df)*tan(theta), rather than incomplete beta.
    lower=math.atan(abs(t)/math.sqrt(df)); upper=math.pi/2; n=8192; h=(upper-lower)/n
    c=2*math.exp(math.lgamma((df+1)/2)-math.lgamma(df/2))/math.sqrt(math.pi)
    value=h/3*(math.cos(lower)**(df-1)+math.cos(upper)**(df-1)+sum((4 if i%2 else 2)*math.cos(lower+i*h)**(df-1) for i in range(1,n)))
    return c*value

class AnalysisTests(unittest.TestCase):
    def test_student_reference_values(self):
        self.assertAlmostEqual(a.student_p(0),1.)
        self.assertAlmostEqual(a.student_p(1,1),.5)
        self.assertAlmostEqual(a.student_p(2.045229642132703),.05,places=12)
        for t in (.1,1,3,8,30,100):
            self.assertLess(abs(a.student_p(t)/independent_p(t)-1),1e-8)

    def test_holm_fixture(self):
        actual=a.holm([.01,.04,.03,.5])
        for x,y in zip(actual,[.04,.09,.09,.5]): self.assertAlmostEqual(x,y)
        self.assertEqual(a.holm([.5,.5]),[1.,1.])

    def test_paired_statistics_fixture(self):
        values=list(range(30)); r=a.compare([100]*30,[100+x for x in values])
        self.assertEqual(r['meanDelta'],14.5); self.assertEqual(r['aWins'],29); self.assertEqual(r['ties'],1)
        self.assertAlmostEqual(r['sdDelta'],math.sqrt(77.5))

    def test_selector_reconstruction_fixture(self):
        rr=[dict(id='r1',serviceId='s',sortOrder=1,expectedAverageProcessTimeSeconds=100),dict(id='r2',serviceId='s',sortOrder=2,expectedAverageProcessTimeSeconds=100)]
        cc=a.candidates(['s'],rr,{'r1':[3,0,0],'r2':[0,1,1]},{'s':0},0)
        self.assertEqual(a.select(cc,a.A)['room'],'r2'); self.assertEqual(a.select(cc,a.B)['room'],'r1')
        self.assertEqual(cc[0]['etaA'],300); self.assertEqual(cc[1]['etaB'],200)

    def test_no_simulator_or_process_execution(self):
        tree=ast.parse((a.HERE/'analysis.py').read_text())
        imports=[node.module or '' for node in ast.walk(tree) if isinstance(node,ast.ImportFrom)]
        imports += [alias.name for node in ast.walk(tree) if isinstance(node,ast.Import) for alias in node.names]
        self.assertFalse(any('simulator' in x or x in ('subprocess','os') for x in imports))
        calls=[node.func.id for node in ast.walk(tree) if isinstance(node,ast.Call) and isinstance(node.func,ast.Name)]
        self.assertNotIn('simulate',calls)

    def test_archived_statistics_and_adjustments(self):
        path=a.HERE/'statistical-comparisons.json'
        if not path.exists(): self.skipTest('Analysis not yet executed')
        rows=a.load(path)
        for r in rows:
            p=independent_p(r['tStatistic']) if r['tStatistic'] is not None else r['pUnadjusted']
            self.assertTrue(math.isclose(p,r['pUnadjusted'],rel_tol=1e-7,abs_tol=1e-250))
            close=a.student_p((r['ci95High']-r['meanDelta'])/(r['sdDelta']/math.sqrt(30))) if r['sdDelta'] else .05
            self.assertAlmostEqual(close,.05,places=10)
        for metric in a.PRIMARY:
            family=sorted([r for r in rows if r['metric']==metric],key=lambda r:r['pUnadjusted'])
            for i,r in enumerate(family):
                expected=min(1.,max((18-j)*family[j]['pUnadjusted'] for j in range(i+1)))
                self.assertAlmostEqual(expected,r['pHolm'],places=14)

    def test_representative_rule_and_charts(self):
        path=a.HERE/'representative-seeds.json'
        if not path.exists(): self.skipTest('Analysis not yet executed')
        pairs=a.load(a.HERE/'paired-differences.json')
        for s in a.load(path):
            candidates=[p for p in pairs if a.cell(p)==a.cell(s)]
            chosen=min(candidates,key=lambda p:(abs(p['delta']['losSeconds']-s['medianDeltaLosSeconds']),p['seed']))
            self.assertEqual(s['seed'],chosen['seed'])
        path=a.HERE/'chart-data.json'
        if path.exists():
            chart=a.load(path); self.assertEqual(chart['statisticalComparisons'],a.load(a.HERE/'statistical-comparisons.json'))
            self.assertEqual(chart['behaviorComparisons'],a.load(a.HERE/'behavior-comparisons.json'))
            self.assertEqual(chart['distributions'],a.load(a.HERE/'case-distributions.json'))

if __name__=='__main__':
    result=unittest.TextTestRunner(verbosity=2).run(unittest.defaultTestLoader.loadTestsFromTestCase(AnalysisTests))
    a.save('analysis-tests.json',{'testsRun':result.testsRun,'failures':len(result.failures),'errors':len(result.errors),'skipped':len(result.skipped),'success':result.wasSuccessful(),
                                'independentPValueMethod':'Simpson integration of transformed Student-t tails, 8192 intervals',
                                'holmCheck':'Independent prefix maximum over sorted raw p-values'})
    raise SystemExit(0 if result.wasSuccessful() else 1)

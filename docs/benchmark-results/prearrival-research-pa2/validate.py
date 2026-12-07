"""Independent checks of delivered statistics, derived data, charts and source preservation."""
import ast
import math
import sys
import statistics as st
import analysis as a
from test_analysis import independent_p

def verify_interval(r,aa,bb):
    dd=[b-x for x,b in zip(aa,bb)]; mean=sum(dd)/len(dd)
    sd=math.sqrt(sum((x-mean)**2 for x in dd)/(len(dd)-1))
    half=2.045229642132753*sd/math.sqrt(30)
    for name,value in [('meanA',sum(aa)/30),('meanB',sum(bb)/30),('meanDelta',mean),('sdDelta',sd),('ci95Low',mean-half),('ci95High',mean+half)]: a.close(r[name],value)
    if sd: assert math.isclose(independent_p(mean/(sd/math.sqrt(30))),r['pUnadjusted'],rel_tol=1e-7,abs_tol=1e-250)
    assert r['n']==30 and r['aWins']+r['ties']+r['bWins']==30

def main():
    rows=a.load(a.HERE/'selected-runs.json'); derived=a.load(a.HERE/'derived-run-metrics.json'); stats=a.load(a.HERE/'statistical-comparisons.json'); behavior=a.load(a.HERE/'behavior-comparisons.json')
    raw={a.runkey(r):r for r in rows}; dr={a.runkey(r):r for r in derived}
    assert len(raw)==len(dr)==1080 and len(a.load(a.HERE/'paired-differences.json'))==540
    count=0
    for r in stats+behavior:
        source=raw if r in stats else dr
        values=[]
        for policy in (a.A,a.B):
            values.append([(source[a.cell(r)+(s,policy)]['metrics'][r['metric']] if source is raw else source[a.cell(r)+(s,policy)][r['metric']]) for s in a.SEEDS])
        verify_interval(r,*values);count+=1
    old=a.load(a.SOURCE/'aggregated-results.json')
    for r in stats:
        o=next(x for x in old if a.cell(x)==a.cell(r) and x['metric']==r['metric'])
        a.close(r['percentageDifference'],o['percentageDifference'])
    pairs=a.load(a.HERE/'paired-differences.json')
    for r in a.load(a.HERE/'exploratory-profile-interactions.json'):
        values=[[next(p for p in pairs if a.cell(p)==(r['workflow'],profile,r['delay']) and p['seed']==s)['delta']['losSeconds'] for s in a.SEEDS] for profile in a.PROFILES]
        verify_interval(r,*values); count+=1
    for r in derived:
        original=raw[a.runkey(r)]; m=original['metrics']
        a.close(m['readyToServiceSeconds'],r['startMeanAfterArrivalSeconds']-r['readyMeanAfterArrivalSeconds'])
        a.close(m['losSeconds'],5*m['physicalWaitSeconds']+(r['totalServiceSeconds']+r['totalTravelSeconds'])/100)
    selections=a.load(a.HERE/'representative-seeds.json');pairs=a.load(a.HERE/'paired-differences.json')
    for chosen in selections:
        group=[p for p in pairs if a.cell(p)==a.cell(chosen)]
        median=st.median(p['delta']['losSeconds'] for p in group)
        expected=min(group,key=lambda p:(abs(p['delta']['losSeconds']-median),p['seed']))
        assert chosen['seed']==expected['seed']
        timeline=a.load(a.HERE/f'{chosen["case"]}-timeline.json')
        for policy in (a.A,a.B):
            for r in timeline[policy]['records']: assert r['ready']<=r['assigned']<=r['checked']==r['queue']<=r['start']<r['end']
            for interval in timeline[policy]['roomIntervals']: assert interval['startMs']<interval['endMs'] and interval['inProgress'] in (0,1)
    events=decisions=0
    for i,row in enumerate(rows):
        trace=a.load(a.SOURCE/'traces'/f'{a.ident(row)}-{row["policy"]}.json.gz')
        events+=len(trace['events']);decisions+=len(trace['decisions'])
        reconstructed=a.load(a.HERE/'decision-reconstructions'/f'{a.ident(row)}-{row["policy"]}.json.gz')
        assert reconstructed['runKey']==list(a.runkey(row)) and len(reconstructed['decisions'])==500
        for recorded,r in zip(trace['decisions'],reconstructed['decisions']):
            assert (recorded['t'],recorded['patient'],recorded['step'],recorded['room'])==(r['tMs'],r['patient'],r['selectedStep'],r['selectedRoom'])
            assert (recorded['alternateStep'],recorded['alternateRoom'])==(r['shadow']['step'],r['shadow']['room'])
        if (i+1)%360==0: print(f'Independent delivery check {i+1}/1080 runs',flush=True)
    assert events==5076000 and decisions==540000
    chart=a.load(a.HERE/'chart-data.json')
    assert chart['statisticalComparisons']==stats and chart['behaviorComparisons']==behavior
    assert chart['trajectoryComparisons']==a.load(a.HERE/'trajectory-comparisons.json')
    assert chart['distributions']==a.load(a.HERE/'case-distributions.json')
    assert len(chart['cellOrder'])==18
    for name,source in chart['timelineSources'].items(): assert (a.HERE/source).exists()
    for ext in ('png','svg','pdf'): assert len(list((a.HERE/'charts').glob(f'*.{ext}')))==19
    # No import or call to the simulator, experiment runner, shell/process execution, or model training.
    for path in a.HERE.glob('*.py'):
        tree=ast.parse(path.read_text(encoding='utf-8'))
        for node in ast.walk(tree):
            if isinstance(node,ast.ImportFrom): assert not any(x in (node.module or '') for x in ('simulator','benchmark','subprocess'))
            if isinstance(node,ast.Call) and isinstance(node.func,ast.Name): assert node.func.id not in ('simulate','runBenchmarkScenario','runExperiment','exec','eval')
            if isinstance(node,ast.Call) and isinstance(node.func,ast.Attribute): assert node.func.attr not in ('system','Popen','check_output','spawn','exec_command')
    a.integrity()
    a.save('validation-results.json',dict(selectedRuns=1080,pairedComparisons=540,cells=18,seedsPerCell=30,
        independentlyCheckedStatisticalRows=count,holmAdjustedPValuesVerified=72,representativeSeedSelectionsVerified=3,
        archivedEventsCounted=events,recordedDecisionRowsRechecked=decisions,chartDataMatchesSourceTables=True,
        figuresVerified=19,figureFormats=['PNG','SVG','PDF'],timelineOrderingVerified=True,
        originalArtifactsPreserved=True,newSimulationRuns=0,newBenchmarkExecutions=0,
        pValueVerification='Independent transformed-density quadrature; incomplete-beta implementation not reused',
        software={'python':sys.version,'matplotlib':'3.11.2 (pre-existing installation)'},
        unavailable=['Unobserved counterfactual outcomes for alternative choices','Separately isolated causal effects of mechanisms','Live clinical benefit or safety data']))
    sources={p.name:a.sha(p) for p in a.HERE.glob('*.py')}
    a.save('reproducibility.json',dict(sourceDirectory=str(a.SOURCE),analysisDirectory=str(a.HERE),python=sys.version,
        sourceHashes=sources,originalVerificationSha256=a.sha(a.SOURCE/'independent-verification.json'),
        commands='See README.md; all stages are read-only analyses of existing runs.',externalDependenciesAdded=[],
        families='Four separate Holm families; 18 cells per primary metric',delta='B-A',scope='S1,S2,S3 only; seeds 20261001..20261030'))
    print('All independent PA-2 checks passed')

if __name__=='__main__': main()

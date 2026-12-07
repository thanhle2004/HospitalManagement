"""Frozen development analysis. Reads completed development summaries; never generates patients or runs a simulator."""
from pathlib import Path
import sys, os, json, math, statistics as st, csv, hashlib, time, ctypes, platform
from collections import defaultdict, Counter
from functools import lru_cache

ROOT = Path(__file__).resolve().parents[5]
OUT = ROOT / 'docs/benchmark-results/prearrival-routing-development'
QUAL = ROOT / 'docs/benchmark-results/prearrival-routing-qualification'
METRICS = ['meanPhysicalWaitSeconds','p95PhysicalWaitSeconds','meanLosSeconds','p95LosSeconds','meanReadyToServiceSeconds','throughputPerHour','utilizationPct','meanCommitments','meanPhysicalQueue']
PRIMARY_METRICS = METRICS[:5]
started = time.perf_counter()

def load(p): return json.loads(Path(p).read_text(encoding='utf-8-sig'))
def save(name, value):
    (OUT/name).write_text(json.dumps(value, indent=2, allow_nan=False)+'\n', encoding='utf-8')
def csvsave(name, rows):
    if not rows: return
    with (OUT/name).open('w', newline='', encoding='utf-8') as f:
        w=csv.DictWriter(f, fieldnames=list(rows[0])); w.writeheader(); w.writerows(rows)
def digest(p):
    h=hashlib.sha256()
    with Path(p).open('rb') as f:
        for b in iter(lambda:f.read(1024*1024), b''): h.update(b)
    return h.hexdigest()

def betacf(a,b,x):
    tiny=1e-300; qab=a+b; qap=a+1; qam=a-1
    c=1.; d=1-qab*x/qap; d=1/(d if abs(d)>tiny else tiny); h=d
    for m in range(1,501):
        aa=m*(b-m)*x/((qam+2*m)*(a+2*m))
        d=1+aa*d; d=d if abs(d)>tiny else tiny
        c=1+aa/c; c=c if abs(c)>tiny else tiny; d=1/d; h*=d*c
        aa=-(a+m)*(qab+m)*x/((a+2*m)*(qap+2*m))
        d=1+aa*d; d=d if abs(d)>tiny else tiny
        c=1+aa/c; c=c if abs(c)>tiny else tiny; d=1/d; delta=d*c; h*=delta
        if abs(delta-1)<2e-14: return h
    raise ArithmeticError('Beta continued fraction did not converge')
def ibeta(a,b,x):
    if x<=0: return 0.
    if x>=1: return 1.
    front=math.exp(math.lgamma(a+b)-math.lgamma(a)-math.lgamma(b)+a*math.log(x)+b*math.log1p(-x))
    return front*betacf(a,b,x)/a if x<(a+1)/(a+b+2) else 1-front*betacf(b,a,1-x)/b
def tail(t,df): return min(1.,max(0.,ibeta(df/2,.5,df/(df+abs(t)**2))))
@lru_cache(None)
def critical(df, two_sided_alpha=.05):
    lo=0.; hi=1.
    while tail(hi,df)>two_sided_alpha: hi*=2
    for _ in range(70):
        mid=(lo+hi)/2
        if tail(mid,df)>two_sided_alpha: lo=mid
        else: hi=mid
    return (lo+hi)/2
def stats(values):
    n=len(values); assert n>=2 and all(math.isfinite(v) for v in values)
    avg=st.mean(values); sd=st.stdev(values); se=sd/math.sqrt(n)
    constant=sd==0
    p=tail(avg/se,n-1) if se else (1. if avg==0 else None)
    return dict(n=n,meanDelta=avg,pairedSD=sd,ci95Low=avg-critical(n-1)*se,ci95High=avg+critical(n-1)*se,
                pUnadjusted=p,constantNonzero=constant and avg!=0,
                positiveSeeds=sum(v>1e-9 for v in values),negativeSeeds=sum(v< -1e-9 for v in values),tiedSeeds=sum(abs(v)<=1e-9 for v in values))
def paired(aa,bb):
    assert len(aa)==len(bb)
    out=stats([a-b for a,b in zip(aa,bb)]); base=st.mean(bb)
    return dict(meanAlternative=st.mean(aa),meanComparator=base,relativePct=None if base==0 else 100*out['meanDelta']/base,**out)
def holm(rows):
    maximum=0.
    for rank,i in enumerate(sorted(range(len(rows)),key=lambda i: rows[i]['pUnadjusted'] if rows[i]['pUnadjusted'] is not None else 1.)):
        p=rows[i]['pUnadjusted']; maximum=max(maximum,(len(rows)-rank)*(p if p is not None else 1.))
        rows[i]['pHolm']=None if p is None else min(1.,maximum)
        rows[i]['holmReject']=p is not None and rows[i]['pHolm']<.05
def memory_peak():
    class COUNTERS(ctypes.Structure):
        _fields_=[('cb',ctypes.c_ulong),('PageFaultCount',ctypes.c_ulong),('PeakWorkingSetSize',ctypes.c_size_t),('WorkingSetSize',ctypes.c_size_t),('QuotaPeakPagedPoolUsage',ctypes.c_size_t),('QuotaPagedPoolUsage',ctypes.c_size_t),('QuotaPeakNonPagedPoolUsage',ctypes.c_size_t),('QuotaNonPagedPoolUsage',ctypes.c_size_t),('PagefileUsage',ctypes.c_size_t),('PeakPagefileUsage',ctypes.c_size_t)]
    psapi=ctypes.WinDLL('psapi'); kernel=ctypes.WinDLL('kernel32'); kernel.GetCurrentProcess.restype=ctypes.c_void_p
    v=COUNTERS(); v.cb=ctypes.sizeof(v)
    if not psapi.GetProcessMemoryInfo(ctypes.c_void_p(kernel.GetCurrentProcess()),ctypes.byref(v),v.cb): raise OSError('Cannot measure peak RSS')
    return v.PeakWorkingSetSize

def selfcheck():
    OUT.mkdir(exist_ok=True)
    assert not (OUT/'run-index.jsonl').exists(), 'Self-check must precede efficacy outcomes'
    assert abs(critical(9)-2.2621571627982055)<1e-10
    assert abs(tail(1,1)-.5)<1e-12
    assert abs(tail(2.2621571627982055,9)-.05)<1e-12
    rows=[dict(pUnadjusted=x) for x in [.01,.04,.03]]; holm(rows)
    assert all(abs(a['pHolm']-b)<1e-12 for a,b in zip(rows,[.03,.06,.06]))
    assert stats([0.]*10)['pUnadjusted']==1
    assert stats([1.]*10)['pUnadjusted'] is None
    d=list(range(10)); assert abs(stats(d)['pairedSD']-math.sqrt(55/6))<1e-12
    # Independent transformed-density Simpson integration cross-checks t tails, including the safety quantile.
    def quadrature(t,df):
        lo=math.atan(abs(t)/math.sqrt(df)); hi=math.pi/2; n=16384; dx=(hi-lo)/n
        c=2*math.exp(math.lgamma((df+1)/2)-math.lgamma(df/2))/math.sqrt(math.pi)
        return c*dx/3*(math.cos(lo)**(df-1)+math.cos(hi)**(df-1)+sum((4 if i%2 else 2)*math.cos(lo+i*dx)**(df-1) for i in range(1,n)))
    for t in [0.,1.,critical(9,.05/3),critical(9,2*.05/365),10.]: assert abs(quadrature(t,9)-tail(t,9))<1e-10
    assert all(a-(1+.05)*b-120<0 for a,b in zip([100,200],[100,200]))
    save('statistics-self-check.json',dict(status='PASS',beforeDevelopmentOutcomes=True,checks=['known df9 t critical','Cauchy tail','known t p','Holm monotonicity','zero and constant differences','sample paired SD','independent quadrature including simultaneous safety critical','transformed safety margin'],
         t95df9=critical(9),tPrimarySimultaneous=critical(9,.05/3),tSafetyOneSided=critical(9,2*.05/365),cpuSeconds=time.process_time(),peakRssBytes=memory_peak(),python=sys.version))
    print('PASS: statistical self-check before efficacy')

def main():
    assert not (OUT/'analysis-summary.json').exists(), 'Refuse overwrite of completed analysis'
    cfg=load(OUT/'experiment-config.json'); lock=load(OUT/'lock.json'); exe=load(OUT/'execution-summary.json')
    assert exe['status']=='PASS' and exe['completedRuns']==6720 and exe['holdoutRuns']==0
    for f in lock['sources']: assert digest(ROOT/f['path'])==f['sha256'], f['path']
    assert digest(OUT/'run-index.jsonl')==exe['runIndexSha256']
    seeds=cfg['seeds']; assert seeds==list(range(1832000001,1832000011)) and not cfg['holdoutAllowed']
    verified=load(OUT/'archive-verification.json'); assert verified['status']=='PASS' and verified['tracesChecked']==6720
    prior=cfg['priorMeasuredCpuSeconds']+cfg['unmeteredPriorCpuReserveSeconds']+lock['lockPreparationCpuSeconds']+exe['cpuSecondsIncludingStartup']+verified['cpuSecondsIncludingStartup']
    def guard():
        assert prior+time.process_time()<cfg['cpuSecondsCap'], 'STOP: analysis cumulative CPU cap'
        assert memory_peak()<cfg['rssBytesCap'], 'STOP: analysis RSS cap'
        size=sum(p.stat().st_size for folder in [OUT,QUAL] for p in folder.rglob('*') if p.is_file())
        assert size<cfg['artifactBytesCap'], 'STOP: analysis artifact cap'
    rows=[json.loads(s) for s in (OUT/'run-index.jsonl').read_text().splitlines()]; assert len(rows)==6720
    idx={}; groups=defaultdict(dict)
    for r in rows:
        assert r['seed'] in seeds and r['violations']==0 and r['verification']['completeVisits']==100 and r['verification']['serviceRecords']==500
        k=(r['arm'],r['profile'],r['workflow'],r['interval'],r['delay'],r['algorithm'],r['seed']); assert k not in idx
        idx[k]=r; groups[k[:-1]][r['seed']]=r
    assert len(groups)==672 and all(set(g)==set(seeds) for g in groups.values())
    def get(arm,p,w,t,d,a,s): return idx[(arm,p,w,t,d,a,s)]
    def values(g,m): return [g[s]['metrics'][m] for s in seeds]
    def cellmeta(k): return dict(arm=k[0],profile=k[1],workflow=k[2],interval=k[3],delay=k[4],algorithm=k[5])
    guard()
    summaries=[]
    for k,g in sorted(groups.items()):
        for m in METRICS:
            v=values(g,m); sd=st.stdev(v); half=critical(9)*sd/math.sqrt(10)
            summaries.append(dict(**cellmeta(k),metric=m,n=10,mean=st.mean(v),sampleSD=sd,ci95Low=st.mean(v)-half,ci95High=st.mean(v)+half,inference='development descriptive'))
    csvsave('algorithm-comparison.csv',summaries)
    # All registered primary domains are aggregated within seed before statistical analysis.
    import numpy as np
    bootstrap=np.random.default_rng(cfg['bootstrapSeed']).integers(0,10,size=(cfg['bootstrapReplicates'],10))
    primaries=[]
    for h in cfg['primary']:
        cells=[(p,w,t,d) for p in cfg['profiles'] for w in h['workflows'] for t in cfg['intervals'] for d in h['delays'] if h['profile']=='ALL' or p==h['profile']]
        assert len(cells)==h['cells']; aa=[]; bb=[]
        for s in seeds:
            if h['id']=='H3':
                a=[get('C_NO_COMMITMENTS',p,w,t,d,'SYSTEM',s)['metrics'][h['metric']] for p,w,t,d in cells]
                b=[get('B_PREARRIVAL',p,w,t,d,'SYSTEM',s)['metrics'][h['metric']] for p,w,t,d in cells]
            else:
                a=[get(h['arm'],p,w,t,d,h['alternative'],s)['metrics'][h['metric']] for p,w,t,d in cells]
                b=[get(h['arm'],p,w,t,d,h['comparator'],s)['metrics'][h['metric']] for p,w,t,d in cells]
            aa.append(st.mean(a)); bb.append(st.mean(b))
        dd=[a-b for a,b in zip(aa,bb)]; result=paired(aa,bb); se=result['pairedSD']/math.sqrt(10)
        boot=np.asarray(dd)[bootstrap].mean(axis=1); bootci=[float(v) for v in np.quantile(boot,[.025,.975])]
        loo=[st.mean(dd[:i]+dd[i+1:]) for i in range(10)]
        flags=[]
        if any(v*result['meanDelta']<0 for v in loo): flags.append('leave-one-seed sign reversal')
        if (result['ci95Low']>0)!=(bootci[0]>0) or (result['ci95High']<0)!=(bootci[1]<0): flags.append('t/bootstrap zero-exclusion disagreement')
        if result['constantNonzero']: flags.append('constant nonzero; no inferential t p-value')
        ratio=np.asarray(aa)[bootstrap].mean(axis=1)-np.asarray(bb)[bootstrap].mean(axis=1)
        denom=np.asarray(bb)[bootstrap].mean(axis=1)
        pct=100*ratio/denom if np.all(denom!=0) else None
        primaries.append(dict(id=h['id'],metric=h['metric'],cells=len(cells),positiveFavors=h['positiveFavors'],**result,
          simultaneous98_333Low=result['meanDelta']-critical(9,.05/3)*se,simultaneous98_333High=result['meanDelta']+critical(9,.05/3)*se,
          bootstrap95Low=bootci[0],bootstrap95High=bootci[1],bootstrapRelative95=None if pct is None else [float(v) for v in np.quantile(pct,[.025,.975])],
          leaveOneSeedMin=min(loo),leaveOneSeedMax=max(loo),seedDifferences=dd,seedAlternativeMeans=aa,seedComparatorMeans=bb,sensitivityFlags=flags))
    holm(primaries); save('primary-hypotheses.json',primaries)
    csvsave('primary-hypotheses.csv',[{k:v for k,v in r.items() if not isinstance(v,(list,dict))} for r in primaries])
    guard()
    comparisons=[]
    def compare(name,altkey,basekey):
        a,b=groups[altkey],groups[basekey]
        for s in seeds: assert a[s]['inputHash']==b[s]['inputHash'], (name,altkey,basekey)
        for m in METRICS:
            comparisons.append(dict(contrast=name,**cellmeta(altkey),comparatorArm=basekey[0],comparatorAlgorithm=basekey[-1],metric=m,
                **paired(values(a,m),values(b,m)),inference='exploratory; ordinary marginal CI; no multiplicity-controlled claim'))
    for k in sorted(groups):
        arm,p,w,t,d,a=k
        if a!='SYSTEM': compare('policy minus SYSTEM',k,(arm,p,w,t,d,'SYSTEM'))
        if arm=='C_NO_COMMITMENTS': compare('C minus B SYSTEM',k,('B_PREARRIVAL',p,w,t,d,'SYSTEM'))
        if arm=='A_FIFO': compare('A_FIFO minus A_READY',k,('A_READY',p,w,t,d,a))
        if arm=='B_PREARRIVAL':
            # Delay vectors differ by design; common arrival/service samples remain paired.
            basekey=('A_FIFO',p,w,t,'S0',a)
            for m in METRICS:
                comparisons.append(dict(contrast='B minus A_FIFO; lifecycle/delay',**cellmeta(k),comparatorArm='A_FIFO',comparatorAlgorithm=a,metric=m,
                    **paired(values(groups[k],m),values(groups[basekey],m)),inference='exploratory modeled delay contrast; not isolated accounting'))
    csvsave('exploratory-paired-comparisons.csv',comparisons)
    # Descriptive endpoint-specific rankings; ties receive identical minimum rank.
    rankings=[]
    for arm in ['A_READY','A_FIFO','B_PREARRIVAL']:
        delays=cfg['delays'] if arm=='B_PREARRIVAL' else ['S0']
        for p in cfg['profiles']:
            for w in cfg['workflows']:
                for t in cfg['intervals']:
                    for d in delays:
                        for m in PRIMARY_METRICS+['throughputPerHour']:
                            vv={a:st.mean(values(groups[(arm,p,w,t,d,a)],m)) for a in cfg['algorithms']}
                            for a,v in vv.items():
                                rank=1+sum((z>v+1e-8 if m=='throughputPerHour' else z<v-1e-8) for z in vv.values())
                                rankings.append(dict(arm=arm,profile=p,workflow=w,interval=t,delay=d,metric=m,algorithm=a,mean=v,rank=rank,inference='descriptive point ranking'))
    csvsave('algorithm-rankings.csv',rankings)
    cells=[(p,w,t,d) for p in cfg['profiles'] for w in cfg['workflows'] for t in cfg['intervals'] for d in cfg['delays']]
    assert len(cells)==72
    pooled=[]; safeties=[]; candidates={}
    for a in cfg['algorithms']:
        aa={m:[st.mean(get('B_PREARRIVAL',p,w,t,d,a,s)['metrics'][m] for p,w,t,d in cells) for s in seeds] for m in METRICS}
        bb={m:[st.mean(get('B_PREARRIVAL',p,w,t,d,'SYSTEM',s)['metrics'][m] for p,w,t,d in cells) for s in seeds] for m in METRICS}
        stats_by_metric={m:paired(aa[m],bb[m]) for m in METRICS}
        pooled.extend(dict(algorithm=a,metric=m,**v) for m,v in stats_by_metric.items())
        if a=='SYSTEM': continue
        safety=[]
        def screen(scope,meta,m,rel,absolute,x,y):
            transformed=[v-(1+rel)*b-absolute for v,b in zip(x,y)]; z=stats(transformed)
            upper=z['meanDelta']+critical(9,2*.05/365)*z['pairedSD']/math.sqrt(10)
            safety.append(dict(algorithm=a,scope=scope,**meta,metric=m,relativeAllowance=rel,absoluteAllowanceSeconds=absolute,
                 **z,simultaneousOneSidedUpper=upper,pointPass=z['meanDelta']<=1e-9,boundPass=upper<=1e-9))
        for p,w,t,d in cells:
            for limit in cfg['safety']:
                m=limit['metric']; x=[get('B_PREARRIVAL',p,w,t,d,a,s)['metrics'][m] for s in seeds]; y=[get('B_PREARRIVAL',p,w,t,d,'SYSTEM',s)['metrics'][m] for s in seeds]
                screen('cell',dict(profile=p,workflow=w,interval=t,delay=d),m,limit['relative'],limit['absolute'],x,y)
        for limit in cfg['pooledSafety']:
            m=limit['metric']; screen('pooled',dict(profile='ALL',workflow='ALL',interval='ALL',delay='ALL'),m,limit['relative'],limit['absolute'],aa[m],bb[m])
        assert len(safety)==365
        failure_reasons=[]
        for m,ceiling in [('meanPhysicalWaitSeconds',-2),('p95PhysicalWaitSeconds',2),('meanLosSeconds',2)]:
            if stats_by_metric[m]['relativePct'] is None or stats_by_metric[m]['relativePct']>ceiling+1e-10: failure_reasons.append(f'{m} pooled change exceeds {ceiling}%')
        failed=sum(not r['pointPass'] for r in safety)
        if failed: failure_reasons.append(f'{failed}/365 point safety limits fail')
        candidates[a]=dict(eligibleForNomination=a in cfg['nomineePriority'],developmentScreenPass=not failure_reasons,
           reasons=failure_reasons,pointSafetyFailures=failed,simultaneousBoundFailures=sum(not r['boundPass'] for r in safety),
           pooledChangesPct={m:stats_by_metric[m]['relativePct'] for m in PRIMARY_METRICS})
        safeties.extend(safety)
    csvsave('pooled-policy-comparisons.csv',pooled); csvsave('safety-screens.csv',safeties)
    nominee=next((a for a in cfg['nomineePriority'] if candidates[a]['developmentScreenPass']),None)
    nomination=dict(priority=cfg['nomineePriority'],nominee=nominee,candidates=candidates,
                    verdict='NO-GO' if nominee is None else 'GO_FOR_SEPARATE_HOLDOUT_APPROVAL',holdoutExecuted=False,
                    qualification='Development uses point screening as registered. Simultaneous bounds reported diagnostically; mandatory confirmation gate remains unchanged.')
    save('nomination.json',nomination)
    # Patient-level and congestion summaries remain descriptive, never substituted for primary endpoints.
    patient=[]; congestion=[]
    for k,g in sorted(groups.items()):
        arms=[g[s]['patientHarmVsSystem'] for s in seeds]
        if all(v is not None for v in arms):
            patient.append(dict(**cellmeta(k),meanPatientLosHarmedFraction=st.mean(v['patientLosHarmedFraction'] for v in arms),
                 maximumPatientLosIncreaseSeconds=max(v['maxPatientLosIncreaseSeconds'] for v in arms),meanStepWaitHarmedFraction=st.mean(v['stepWaitHarmedFraction'] for v in arms),maxStepWaitIncreaseSeconds=max(v['maxStepWaitIncreaseSeconds'] for v in arms)))
        congestion.append(dict(**cellmeta(k),meanCommitmentImbalance=st.mean(g[s]['diagnostics']['meanWithinServiceCommitmentImbalance'] for s in seeds),
             meanQueueImbalance=st.mean(g[s]['diagnostics']['meanWithinServiceQueueImbalance'] for s in seeds),meanCheckinDelaySeconds=st.mean(g[s]['diagnostics']['meanAssignmentToCheckinSeconds'] for s in seeds),
             meanDrainSeconds=st.mean(g[s]['diagnostics']['drainAfterLastArrivalSeconds'] for s in seeds)))
    csvsave('patient-harm-exploratory.csv',patient); csvsave('congestion-diagnostics.csv',congestion)
    guard()
    save('analysis-summary.json',dict(status='PASS',stage='DEVELOPMENT_ONLY',primaryHypotheses=primaries,nomination=nomination,
        runCount=len(rows),cells=len(groups),summaryRows=len(summaries),exploratoryComparisons=len(comparisons),rankingRows=len(rankings),safetyRows=len(safeties),
        zeroInvariantViolations=True,holdoutInputsGenerated=0,holdoutRuns=0,bootstrapSeed=cfg['bootstrapSeed'],bootstrapReplicates=10000,
        cpuSeconds=time.process_time(),wallSeconds=time.perf_counter()-started,peakRssBytes=memory_peak(),python=sys.version,numpy=np.__version__))
    print(json.dumps(dict(status='PASS',primaries=[{k:h[k] for k in ['id','meanDelta','pairedSD','pUnadjusted','pHolm']} for h in primaries],nominee=nominee)))

if __name__=='__main__':
    try:
        selfcheck() if '--self-check' in sys.argv else main()
    except Exception as e:
        OUT.mkdir(exist_ok=True)
        save('STOP-analysis-failure.json',dict(error=repr(e),cpuSeconds=time.process_time(),holdoutRuns=0))
        raise

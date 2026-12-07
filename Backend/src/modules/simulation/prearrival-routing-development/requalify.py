"""Independent high-precision validation. Not an alternative analysis or simulator."""
import importlib.util, itertools
from decimal import Decimal
from analyze import *
import mpmath as mp

mp.mp.dps=80
results=[]
def check(name,actual,expected,absolute=1e-12,relative=0.):
    error=abs(float(actual)-float(expected)); limit=max(absolute,relative*abs(float(expected)))
    results.append(dict(name=name,actual=float(actual),reference=mp.nstr(expected,80),absoluteError=error,tolerance=limit,passed=error<=limit))
    assert error<=limit, (name,error,limit)
def reference_tail(t,df):
    t=mp.mpf(str(t)); nu=mp.mpf(df)
    return mp.betainc(nu/2,mp.mpf('.5'),0,nu/(nu+t*t),regularized=True)
def reference_quantile(df,alpha):
    alpha=mp.mpf(str(alpha)); lo=mp.mpf(0); hi=mp.mpf(1)
    while reference_tail(hi,df)>alpha: hi*=2
    for _ in range(300):
        mid=(lo+hi)/2
        if reference_tail(mid,df)>alpha: lo=mid
        else: hi=mid
    return (lo+hi)/2
def run():
    assert not (OUT/'run-index.jsonl').exists() and not (OUT/'lock.json').exists()
    correction=load(OUT/'reference-correction.json')
    original=(OUT/'analyze-before-reference-correction.py.txt').read_bytes()
    current=Path(__file__).with_name('analyze.py').read_bytes()
    assert original.replace(b'2.2621571627409915',b'2.2621571627982055')==current
    assert hashlib.sha256(original).hexdigest()==correction['beforeSha256']
    assert hashlib.sha256(current).hexdigest()==correction['afterSha256']
    q=reference_quantile(9,'.05'); check('corrected df9 critical',critical(9),q)
    check('original failed tail assertion, corrected reference',tail(2.2621571627982055,9),mp.mpf('.05'))
    nu=mp.mpf(9); density=lambda x:mp.gamma((nu+1)/2)/(mp.sqrt(nu*mp.pi)*mp.gamma(nu/2))*(1+x*x/nu)**(-(nu+1)/2)
    integrated=2*mp.quad(density,[q,mp.inf])
    assert abs(integrated-mp.mpf('.05'))<mp.mpf('1e-70')
    results.append(dict(name='80-digit incomplete-beta root versus independent NIST-density integral',reference=mp.nstr(q,80),tail=mp.nstr(integrated,80),passed=True))
    for df,t in itertools.product([1,2,5,9,29,99],[0.,.1,1.,2.,5.,10.]):
        check(f'two-sided tail df={df} t={t}',tail(t,df),reference_tail(t,df))
    for df,alpha in itertools.product([1,2,5,9,29,99],['.5','.1','.05','.01',str(.05/3),str(2*.05/365),'.000001']):
        expected=reference_quantile(df,alpha)
        check(f'quantile df={df} alpha={alpha}',critical(df,float(alpha)),expected,relative=1e-12)
        check(f'quantile tail roundtrip df={df} alpha={alpha}',tail(float(expected),df),mp.mpf(alpha))
    aa=[mp.mpf(str(x)) for x in [1,3,4,8,9,12,13,17,18,21]]
    bb=[mp.mpf(str(x)) for x in [0,1,2,3,5,7,8,10,12,14]]
    dd=[a-b for a,b in zip(aa,bb)]; mu=mp.fsum(dd)/10; sd=mp.sqrt(mp.fsum((d-mu)**2 for d in dd)/9); se=sd/mp.sqrt(10)
    calc=paired(list(map(float,aa)),list(map(float,bb)))
    check('paired mean difference',calc['meanDelta'],mu); check('sample paired SD ddof=1',calc['pairedSD'],sd)
    for alpha in ['.05',str(.05/3)]:
        crit=reference_quantile(9,alpha)
        check(f'CI lower alpha={alpha}',calc['meanDelta']-critical(9,float(alpha))*calc['pairedSD']/math.sqrt(10),mu-crit*se)
        check(f'CI upper alpha={alpha}',calc['meanDelta']+critical(9,float(alpha))*calc['pairedSD']/math.sqrt(10),mu+crit*se)
    # Average two cells inside each seed, then compute SD over ten seed means.
    matrix=[[float(d),float(d*3)] for d in dd]
    seed_means=[st.mean(row) for row in matrix]; seed_stats=stats(seed_means)
    check('seed-level domain mean',seed_stats['meanDelta'],2*mu); check('seed-level domain SD',seed_stats['pairedSD'],2*sd)
    assert seed_stats['n']==10
    for ps in [[.01,.04,.03],[0.,.05,.5],[.01,.01,.01],[1.,1.,1.],[.001,.01,.02,.9]]:
        got=[dict(pUnadjusted=p) for p in ps]; holm(got)
        for i,p in enumerate(ps):
            ordered=sorted(range(len(ps)),key=lambda j:ps[j]); rank=ordered.index(i)
            exact=min(Decimal(1),max(Decimal(str(ps[j]))*Decimal(len(ps)-k) for k,j in enumerate(ordered[:rank+1])))
            check(f'Holm {ps} index={i}',got[i]['pHolm'],mp.mpf(str(exact)))
    for family in [3,18,72,365]:
        alpha=mp.mpf('.05')/family
        upper=mu+reference_quantile(9,mp.nstr(2*alpha,80))*se
        check(f'one-sided Bonferroni upper family={family}',float(mu)+critical(9,2*.05/family)*float(sd)/math.sqrt(10),upper)
    zero=stats([0.]*10); constant=stats([2.]*10); negative=stats([-2.]*10)
    assert zero['pUnadjusted']==1 and zero['ci95Low']==zero['ci95High']==zero['pairedSD']==0
    assert constant['pUnadjusted'] is None and constant['constantNonzero'] and constant['ci95Low']==constant['ci95High']==2
    assert negative['pUnadjusted'] is None and negative['constantNonzero'] and negative['ci95Low']==negative['ci95High']==-2
    assert paired([0.]*10,[0.]*10)['relativePct'] is None
    results.append(dict(name='zero variance, constant nonzero signs, zero denominator',passed=True))
    save('independent-statistical-requalification.json',dict(status='PASS',checks=results,mpmathVersion=mp.__version__,decimalDigits=80,
        correctedCritical=mp.nstr(q,80),originalFailurePreserved=True,formulasUnchanged=True,assertionToleranceUnchanged='1e-12',
        cpuSeconds=time.process_time(),peakRssBytes=memory_peak(),python=sys.version,developmentRuns=0,holdoutInputs=0,holdoutRuns=0))
    print(json.dumps(dict(status='PASS',independentChecks=len(results),critical=mp.nstr(q,40))))
if __name__=='__main__':
    try: run()
    except Exception as error:
        save('STOP-requalification-failure.json',dict(status='STOP',error=repr(error),completedChecks=results,developmentRuns=0,holdoutRuns=0)); raise

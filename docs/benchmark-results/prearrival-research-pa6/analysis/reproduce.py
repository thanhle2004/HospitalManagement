"""Reproduce statistics from saved run summaries; never execute simulator code."""
from common import *
from collections import Counter,defaultdict
from functools import lru_cache
import itertools

def tail(t,df):
 lo=math.atan(abs(t)/math.sqrt(df));hi=math.pi/2;n=8192;dx=(hi-lo)/n
 c=2*math.exp(math.lgamma((df+1)/2)-math.lgamma(df/2))/math.sqrt(math.pi)
 return c*dx/3*(math.cos(lo)**(df-1)+math.cos(hi)**(df-1)+sum((4 if i%2 else 2)*math.cos(lo+i*dx)**(df-1) for i in range(1,n)))
@lru_cache(None)
def critical(df):
 lo,hi=0.,10.
 for _ in range(45):
  mid=(lo+hi)/2
  if tail(mid,df)>.05:lo=mid
  else:hi=mid
 return (lo+hi)/2
def paired(aa,bb):
 n=len(aa);dd=[b-a for a,b in zip(aa,bb)];avg=sum(dd)/n;sd=(sum((d-avg)**2 for d in dd)/(n-1))**.5;se=sd/math.sqrt(n);half=critical(n-1)*se
 return dict(n=n,meanA=sum(aa)/n,meanB=sum(bb)/n,meanDelta=avg,sdDelta=sd,ci95Low=avg-half,ci95High=avg+half,pUnadjusted=tail(avg/se,n-1) if se else 1. if avg==0 else 0.,aWins=sum(d>1e-9 for d in dd),bWins=sum(d< -1e-9 for d in dd),ties=sum(abs(d)<=1e-9 for d in dd),percentageDifference=100*avg/(sum(aa)/n) if sum(aa) else None)
def compare(saved,calc):
 for field in calc:
  if field not in saved:continue
  if calc[field] is None:assert saved[field] is None
  elif field=='pUnadjusted':assert math.isclose(saved[field],calc[field],rel_tol=3e-7,abs_tol=1e-200),(field,saved[field],calc[field])
  else:close(saved[field],calc[field])
def holm(rows,field='pHolm'):
 order=sorted(range(len(rows)),key=lambda i:rows[i]['pUnadjusted']);maximum=0
 for j,i in enumerate(order):
  maximum=max(maximum,(len(rows)-j)*rows[i]['pUnadjusted']);q=min(1,maximum);rows[i][field]=q

def reproduce():
 assert read('analysis/source-audit.json')['status']=='PASS'
 baseline={r['path']:r['sha256'] for r in read('analysis/protected-before.json')}
 raw1=load(PHASES[1]/'raw-runs.json');raw4=load(PHASES[4]/'results/integrated-index.json');hist=load(PHASES[4]/'results/run-metrics.json')
 ex=load(PHASES[5]/'exploratory/results/run-metrics.json');co=load(PHASES[5]/'confirmatory/results/run-metrics.json')
 assert [len(x) for x in (raw1,raw4,hist,ex,co)]==[1800,3240,3240,1440,4320]
 registry=load(PHASES[5]/'seed-registry.json');ss=[set(range(20261001,20261031)),set(registry['exploratory']['seeds']),set(registry['confirmatory']['seeds']),set(registry['validation']['seeds'])]
 assert [len(s) for s in ss]==[30,10,30,1] and all(not ss[i]&ss[j] for i in range(4) for j in range(i))
 unique={};members=defaultdict(set)
 def add(r,phase,origin):
  k=key(r);t=k[0];ident='-'.join(map(str,k[1:]));tr=r.get('sourceTrace',relative(PHASES[1]/'traces'/f'{ident}.json.gz'));inp=r.get('sourceInput',relative(PHASES[1]/'inputs'/f"{'-'.join(map(str,k[1:-1]))}.json.gz"))
  assert tr in baseline and inp in baseline
  if k in unique:
   assert unique[k]['fingerprint']==r['fingerprint'] and unique[k]['traceSha256']==baseline[tr]
  else:unique[k]=dict(arrivalIntervalSeconds=t,workflow=r['workflow'],processingProfile=r['processingProfile'],delay=r['delay'],seed=r['seed'],policy=r['policy'],origin=origin,fingerprint=r['fingerprint'],sourceTrace=tr,traceSha256=baseline[tr],sourceInput=inp)
  members[k].add(phase)
 for phase,rows,origin in [('PA-1',raw1,'historical exploratory'),('PA-4',raw4,'historical exploratory'),('PA-5 exploratory',ex,'fresh exploratory'),('PA-5 holdout',co,'independent confirmatory')]:
  assert len({key(r) for r in rows})==len(rows)
  for r in rows:add(r,phase,origin)
 selected=load(PHASES[2]/'selected-runs.json');r1={key(r):r for r in raw1};r4={key(r):r for r in hist}
 assert len(selected)==1080 and len({key(r) for r in selected})==1080
 for r in selected:
  orig=r1[key(r)];assert r['fingerprint']==orig['fingerprint'] and r['metrics']==orig['metrics'];members[key(r)].add('PA-2');members[key(r)].add('PA-3')
 r3=load(PHASES[3]/'results/run-metrics.json');assert {key(r) for r in r3}=={key(r) for r in selected}
 for r in r3:close(r['losMeanSeconds'],r4[key(r)]['metrics']['losSeconds']);close(r['losP95Seconds'],r4[key(r)]['metrics']['p95LosSeconds'])
 for r in hist:
  if r['arrivalIntervalSeconds']==10:
   orig=r1[key(r)];assert r['fingerprint']==orig['fingerprint']
   for m in set(r['metrics'])&set(orig['metrics']):close(r['metrics'][m],orig['metrics'][m])
 assert len(unique)==9720
 for k,r in unique.items():
  partner=k[:-1]+(B if k[-1]==A else A,);assert partner in unique and unique[partner]['fingerprint']==r['fingerprint'];r['usedBy']='; '.join(sorted(members[k]))
 csvsave('analysis/unique-run-inventory.csv',list(unique.values()))
 # Confirm each stage against raw indexes and verified source hashes, without replaying events.
 for stage,rows in [('exploratory',ex),('confirmatory',co)]:
  raw=load(PHASES[5]/stage/'raw/run-index.json');assert {key(r) for r in raw}=={key(r) for r in rows}
  for r in rows:assert r['traceSha256']==baseline[r['sourceTrace']]
  assert load(PHASES[5]/stage/'validation/events.json')['status']=='PASS'
  assert load(PHASES[5]/stage/'validation/statistics.json')['status']=='PASS'
 # Identity from every saved unique experimental pair, including historical S0/S4.
 numeric={key(r):r for r in raw1+hist+ex+co};identities=[]
 for k,a in numeric.items():
  if k[-1]!=A:continue
  b=numeric[k[:-1]+(B,)];dl=b['metrics']['losSeconds']-a['metrics']['losSeconds'];dw=b['metrics']['physicalWaitSeconds']-a['metrics']['physicalWaitSeconds'];close(dl,5*dw)
  identities.append(dict(arrivalIntervalSeconds=k[0],workflow=k[1],processingProfile=k[2],delay=k[3],seed=k[4],deltaMeanLosSeconds=dl,fiveTimesDeltaMeanPhysicalWaitSeconds=5*dw,residualSeconds=dl-5*dw))
 assert len(identities)==4860;csvsave('analysis/fixed-work-identity.csv',identities)
 # Independently recalculate all unified primary estimates, intervals, t p-values and Holm families.
 unified=[];statschecks=[];practical=[]
 for cohort,rows,folder,n,family,expected_seeds in [('historical exploratory',hist,PHASES[4]/'results',30,54,ss[0]),('PA-5 exploratory',ex,PHASES[5]/'exploratory/results',10,72,ss[1]),('PA-5 holdout',co,PHASES[5]/'confirmatory/results',30,72,ss[2])]:
  idx={key(r):r for r in rows};saved=load(folder/'aggregated-metrics.json');current=[];orig={}
  for r in saved:
   if r['metric'] not in PRIMARY:continue
   base=(r['arrivalIntervalSeconds'],)+cell(r);seedset={k[-2] for k in idx if k[:4]==base};assert seedset==expected_seeds
   a,b=[[idx[base+(s,pol)]['metrics'][r['metric']] for s in sorted(seedset)] for pol in (A,B)];calc=paired(a,b);compare(r,calc)
   out=dict(cohort=cohort,arrivalIntervalSeconds=base[0],workflow=base[1],processingProfile=base[2],delay=base[3],metric=r['metric'],**calc,familySize=family,source=relative(folder/'aggregated-metrics.json'),inference='confirmatory' if cohort=='PA-5 holdout' else 'exploratory')
   current.append(out);orig[(base,r['metric'])]=r
  assert len(current)==family*5
  for m in PRIMARY:
   fam=[r for r in current if r['metric']==m];assert len(fam)==family;holm(fam)
   for r in fam:
    savedr=orig[((r['arrivalIntervalSeconds'],)+cell(r),m)];close(r['pHolm'],savedr['pHolm']);r['classification']='inconclusive' if r['pHolm']>=.05 else 'A' if r['meanDelta']>0 else 'B'
    assert r['classification']==savedr['classification']
    for screen in savedr.get('practicalSensitivity',[]):
     margin=None if screen['kind']=='percentOfA' and r['meanA']==0 else r['meanA']*screen['threshold']/100 if screen['kind']=='percentOfA' else screen['threshold']
     within=None if margin is None else r['ci95Low']>=-margin and r['ci95High']<=margin
     assert screen['ciWithin']==within
     practical.append(dict(cohort=cohort,arrivalIntervalSeconds=r['arrivalIntervalSeconds'],workflow=r['workflow'],processingProfile=r['processingProfile'],delay=r['delay'],metric=m,kind=screen['kind'],threshold=screen['threshold'],margin=margin,ciWithin=within,meanWithin=None if margin is None else abs(r['meanDelta'])<=margin))
  unified.extend(current);statschecks.append(dict(cohort=cohort,rows=len(current),sampleSize=n,familySize=family,method='Independent transformed-t quadrature, bisection critical values, paired arithmetic and sorted Holm',status='PASS'))
 # PA-2 has four primary families of 18, not the later five families of 54 or 72.
 p2checks=[];idx={key(r):r for r in selected}
 for metric in ('physicalWaitSeconds','p95PhysicalWaitSeconds','losSeconds','readyToServiceSeconds'):
  fam=[];saved=[]
  for r in load(PHASES[2]/'statistical-comparisons.json'):
   if r['metric']!=metric:continue
   a,b=[[idx[(10,)+cell(r)+(s,pol)]['metrics'][metric] for s in sorted(ss[0])] for pol in (A,B)];calc=paired(a,b);compare(r,calc);fam.append(calc);saved.append(r)
  assert len(fam)==18;holm(fam)
  for r,o in zip(fam,saved):close(r['pHolm'],o['pHolm'])
  p2checks.append(dict(metric=metric,cells=18,A=sum(r['pHolm']<.05 and r['meanDelta']>0 for r in fam),B=sum(r['pHolm']<.05 and r['meanDelta']<0 for r in fam),inconclusive=sum(r['pHolm']>=.05 for r in fam)))
 csvsave('analysis/unified-results.csv',unified);save('analysis/unified-results.json',unified);csvsave('analysis/practical-significance.csv',practical);save('analysis/practical-significance.json',practical)
 summary=[]
 for cohort,t,m in itertools.product(['historical exploratory','PA-5 exploratory','PA-5 holdout'],INTERVALS,PRIMARY):
  rr=[r for r in unified if r['cohort']==cohort and r['arrivalIntervalSeconds']==t and r['metric']==m]
  if rr:summary.append(dict(cohort=cohort,arrivalIntervalSeconds=t,metric=m,cells=len(rr),A=sum(r['classification']=='A' for r in rr),B=sum(r['classification']=='B' for r in rr),inconclusive=sum(r['classification']=='inconclusive' for r in rr),minimumDeltaSeconds=min(r['meanDelta'] for r in rr),maximumDeltaSeconds=max(r['meanDelta'] for r in rr),descriptiveMeanDeltaSeconds=st.mean(r['meanDelta'] for r in rr)))
 csvsave('analysis/primary-metrics-summary.csv',summary);save('analysis/primary-metrics-summary.json',summary)
 capacity=[];factors=[]
 for cohort,rows in [('historical exploratory',hist),('PA-5 exploratory',ex),('PA-5 holdout',co)]:
  for t in sorted({r['arrivalIntervalSeconds'] for r in rows}):
   for profile in PROFILES:
    for pol in (A,B):
     rr=[r for r in rows if r['arrivalIntervalSeconds']==t and r['processingProfile']==profile and r['policy']==pol]
     fractions=[r['workload']['roomBusyFractions'] for r in rr]
     capacity.append(dict(cohort=cohort,arrivalIntervalSeconds=t,processingProfile=profile,policy=pol,nominalBottleneckLoad=(300 if profile=='HOMOGENEOUS' else 900)/(2*t),nominalAggregateLoad=(1500 if profile=='HOMOGENEOUS' else 2460)/(10*t),meanGlobalPhysicalQueue=st.mean(r['metrics']['meanPhysicalQueueLength'] for r in rr),meanUtilizationPct=st.mean(r['metrics']['utilizationPct'] for r in rr),meanDUtilizationPct=100*st.mean((f['ROOM_D_1']+f['ROOM_D_2'])/2 for f in fractions),meanDrainSeconds=st.mean(r['workload']['drainAfterLastArrivalSeconds'] for r in rr),meanMakespanSeconds=st.mean(r['metrics']['makespanSeconds'] for r in rr),scope='Equal-weight descriptive means across workflows/delays/seeds'))
 for cohort in ('historical exploratory','PA-5 holdout'):
  for t in INTERVALS:
   for factor,levels in [('workflow',WF),('processingProfile',PROFILES),('delay',DELAYS)]:
    for level in levels:
     rr=[r for r in unified if r['cohort']==cohort and r['arrivalIntervalSeconds']==t and r['metric']=='losSeconds' and r[factor]==level]
     if rr:factors.append(dict(cohort=cohort,arrivalIntervalSeconds=t,factor=factor,level=level,cells=len(rr),descriptiveMeanDeltaSeconds=st.mean(r['meanDelta'] for r in rr),minDeltaSeconds=min(r['meanDelta'] for r in rr),maxDeltaSeconds=max(r['meanDelta'] for r in rr),A=sum(r['classification']=='A' for r in rr),B=sum(r['classification']=='B' for r in rr),inconclusive=sum(r['classification']=='inconclusive' for r in rr),scope='Descriptive averaging of heterogeneous cells; not a factorial interaction test'))
 csvsave('analysis/capacity-regime-summary.csv',capacity);save('analysis/capacity-regime-summary.json',capacity);csvsave('analysis/factor-summary.csv',factors);save('analysis/factor-summary.json',factors)
 # Machine-readable claim ledger used by both reports and final validation.
 hold=[r for r in unified if r['cohort']=='PA-5 holdout'];los=[r for r in hold if r['metric']=='losSeconds'];under=[r for r in los if regime(r)=='below nominal capacity'];boundary=[r for r in los if regime(r)=='nominal boundary']
 primarycounts={m:dict(A=sum(r['classification']=='A' for r in hold if r['metric']==m),B=sum(r['classification']=='B' for r in hold if r['metric']==m),inconclusive=sum(r['classification']=='inconclusive' for r in hold if r['metric']==m)) for m in PRIMARY}
 cases=[r for r in los if r['arrivalIntervalSeconds']==600 and r['processingProfile']=='HETEROGENEOUS' and r['delay']=='S3' and r['workflow'] in ('INDEPENDENT','PARTIAL')]
 assert [round(r['meanDelta'],2) for r in cases]==[596.53,418.98]
 small=[r for r in practical if r['cohort']=='PA-5 holdout' and r['arrivalIntervalSeconds']==600 and r['metric']=='losSeconds' and r['kind']=='percentOfA' and r['threshold']==5];assert sum(r['ciWithin'] is True for r in small)==16
 ei={(r['arrivalIntervalSeconds'],)+cell(r)+(r['metric'],):r for r in unified if r['cohort']=='PA-5 exploratory'};supported=[r for r in hold if ei[(r['arrivalIntervalSeconds'],)+cell(r)+(r['metric'],)]['classification']!='inconclusive'];confirmed=sum(r['classification']==ei[(r['arrivalIntervalSeconds'],)+cell(r)+(r['metric'],)]['classification'] for r in supported)
 assert len(supported)==confirmed==247
 tailindex={(r['arrivalIntervalSeconds'],)+cell(r):r for r in hold if r['metric']=='p95LosSeconds'}
 claims=dict(uniqueExperimentalRuns=9720,uniquePairs=4860,comparableS1S3Runs=9000,comparableS1S3Pairs=4500,pa1Runs=1800,pa4NewRuns=2160,pa5Runs=5760,pa5Pairs=2880,holdoutRuns=4320,holdoutPairs=2160,exploratoryRuns=1440,excludedPa5Fixtures=48,identityPairsChecked=len(identities),maxIdentityResidualSeconds=max(abs(r['residualSeconds']) for r in identities),holdoutPrimaryCounts=primarycounts,holdoutMeanCountsByInterval={str(t):[next(r[x] for r in summary if r['cohort']=='PA-5 holdout' and r['arrivalIntervalSeconds']==t and r['metric']=='losSeconds') for x in ('A','B','inconclusive')] for t in (150,240,450,600)},smallMeanLos600=16,important600Cases=cases,exploratorySupported=len(supported),holdoutReplicated=confirmed,holdoutMeanTailOppositeSigns=sum(r['meanDelta']*tailindex[(r['arrivalIntervalSeconds'],)+cell(r)]['meanDelta']<0 for r in los),underCapacityLosCounts={x:sum(r['classification']==x for r in under) for x in ('A','B','inconclusive')},boundaryLosCounts={x:sum(r['classification']==x for r in boundary) for x in ('A','B','inconclusive')},boundaryWholeCIAbove5Percent=sum(r['ci95Low']>.05*r['meanA'] for r in boundary))
 save('analysis/claims.json',claims)
 save('analysis/statistical-reproduction.json',dict(status='PASS',cohorts=statschecks,primaryEstimatesReproduced=len(unified),pa2PrimaryEstimates=72,pa2Counts=p2checks,identityPairs=len(identities),identityExceptions=0,identityMaximumAbsoluteResidualSeconds=claims['maxIdentityResidualSeconds'],sourceOverlapVerified=True,seedSetsDisjoint=True,holdoutTraceHashesAudited=4320,newFullEventVerification=False,newSimulationRuns=0))
 print('Statistical reproduction PASS: 990 unified primary estimates; 72 PA-2 primary estimates; 4,860 fixed-work pairs; 9,720 unique experimental identities',flush=True)

if __name__=='__main__':reproduce()

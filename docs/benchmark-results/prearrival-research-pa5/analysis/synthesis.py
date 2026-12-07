from common import *
from collections import Counter
import functools
h.student_critical=functools.lru_cache(None)(h.student_critical)
def synthesize():
 er=read('exploratory/results/run-metrics.json');cr=read('confirmatory/results/run-metrics.json');es=read('exploratory/results/aggregated-metrics.json');cs=read('confirmatory/results/aggregated-metrics.json')
 ei={(r['arrivalIntervalSeconds'],)+cell(r)+(r['metric'],):r for r in es};ci={(r['arrivalIntervalSeconds'],)+cell(r)+(r['metric'],):r for r in cs}
 agreement=[];pooled=[];capacity=[];practical=[]
 for t in INTERVALS:
  for w in WF:
   for p in PROFILES:
    for d in DELAYS:
     meta=dict(arrivalIntervalSeconds=t,workflow=w,processingProfile=p,delay=d);base=(t,w,p,d)
     for m in PRIMARY:
      e,c=ei[base+(m,)],ci[base+(m,)];agreement.append(dict(**meta,metric=m,exploratoryDelta=e['meanDelta'],confirmatoryDelta=c['meanDelta'],exploratoryClass=e['classification'],confirmatoryClass=c['classification'],sameDirection=e['meanDelta']*c['meanDelta']>0 or e['meanDelta']==c['meanDelta']==0,exploratorySupported=e['classification']!='inconclusive',confirmedSameSupportedDirection=e['classification']==c['classification'] and c['classification']!='inconclusive'))
      vals=[[r['metrics'][m] for r in er+cr if key(r)[:4]==base and r['policy']==pol] for pol in (A,B)];assert all(len(v)==40 for v in vals)
      pooled.append(dict(**meta,metric=m,meanA=st.mean(vals[0]),meanB=st.mean(vals[1]),meanDelta=st.mean(vals[1])-st.mean(vals[0]),n=40,inference='Descriptive pooled cohorts only; no confirmatory test or p-value'))
     for threshold in (1,5,10):
      screens=[next(x for x in ci[base+(m,)]['practicalSensitivity'] if x['kind']=='percentOfA' and x['threshold']==threshold) for m in PRIMARY]
      practical.append(dict(**meta,thresholdPercent=threshold,allFiveDefined=all(x['ciWithin'] is not None for x in screens),allFiveIntervalsWithin=all(x['ciWithin'] is True for x in screens),losIntervalWithin=screens[0]['ciWithin'],p95LosIntervalWithin=screens[1]['ciWithin']))
 for stage,rows in [('exploratory',er),('confirmatory',cr)]:
  for t in INTERVALS:
   for p in PROFILES:
    for s in 'ABCDE':
     ex=300 if p=='HOMOGENEOUS' else dict(A=300,B=600,C=420,D=900,E=240)[s];capacity.append(dict(stage=stage,arrivalIntervalSeconds=t,processingProfile=p,service='SERVICE_'+s,expectedSeconds=ex,compatibleRooms=2,nominalOfferedLoad=ex/(2*t),regime='over nominal capacity' if ex/(2*t)>1 else 'at nominal boundary' if ex/(2*t)==1 else 'below nominal capacity'))
 save('results/exploratory-holdout-consistency.json',agreement);save('results/descriptive-pooled.json',pooled);save('results/nominal-capacity.json',capacity);save('results/practical-similarity.json',practical)
 # Complete service-specific observed summaries; n is seeds, not individual rooms or patients.
 service_stats=[]
 for stage,rows in [('exploratory',er),('confirmatory',cr)]:
  idx={key(r):r for r in rows}
  for t in INTERVALS:
   for w in WF:
    for p in PROFILES:
     for d in DELAYS:
      for svc in ['SERVICE_'+s for s in 'ABCDE']:
       for field in ('busyFraction','meanPhysicalWaitSeconds','maxPhysicalWaitSeconds'):
        aa,bb=[[next(x[field] for x in idx[(t,w,p,d,seed,pol)]['services'] if x['service']==svc) for seed in seeds(stage)] for pol in (A,B)]
        dd=[b-a for a,b in zip(aa,bb)];half=h.student_critical(len(dd)-1)*st.stdev(dd)/len(dd)**.5
        service_stats.append(dict(stage=stage,arrivalIntervalSeconds=t,workflow=w,processingProfile=p,delay=d,service=svc,metric=field,meanA=st.mean(aa),meanB=st.mean(bb),meanDelta=st.mean(dd),ci95Low=st.mean(dd)-half,ci95High=st.mean(dd)+half,n=len(dd),scope='Exploratory unadjusted paired interval'))
 save('results/service-specific-metrics.json',service_stats)
 print('Cohort synthesis, practical screens and capacity tables complete',flush=True)
if __name__=='__main__':synthesize()

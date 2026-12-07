from common import *
import functools
h.student_critical=functools.lru_cache(None)(h.student_critical)
def analyze(stage):
 rows=read(f'{stage}/results/run-metrics.json');ss=seeds(stage);idx={key(r):r for r in rows};pairs=[];stats=[];inter=[];mechanisms=[]
 assert len(rows)==72*len(ss)*2
 for t in INTERVALS:
  for w in WF:
   for p in PROFILES:
    for d in DELAYS:
     meta=dict(stage=stage,arrivalIntervalSeconds=t,workflow=w,processingProfile=p,delay=d);rr=[[idx[(t,w,p,d,s,pol)] for pol in (A,B)] for s in ss]
     for a,b in rr:
      assert a['fingerprint']==b['fingerprint'];delta={m:b['metrics'][m]-a['metrics'][m] for m in PRIMARY+SECONDARY};close(delta['losSeconds'],5*delta['physicalWaitSeconds']);close(delta['totalIdleRoomSeconds'],10*delta['makespanSeconds']);pairs.append(dict(**meta,seed=a['seed'],delta=delta))
     for m in PRIMARY+SECONDARY:
      aa=[a['metrics'][m] for a,b in rr];bb=[b['metrics'][m] for a,b in rr];r=dict(**meta,metric=m,**h.compare(aa,bb,m in ('throughputPerHour','utilizationPct')))
      r['practicalSensitivity']=[dict(kind=kind,threshold=x,margin=margin,meanWithin=abs(r['meanDelta'])<=margin,ciWithin=r['ci95Low']>=-margin and r['ci95High']<=margin) for kind,vals in [('percentOfA',[1,5,10]),('seconds',[30,60,300])] for x in vals for margin in [(r['meanA']*x/100 if kind=='percentOfA' else x)]] if m in PRIMARY else []
      if r['meanA']==0:
       for screen in r['practicalSensitivity']:
        if screen['kind']=='percentOfA':screen.update(margin=None,meanWithin=None,ciWithin=None,reason='Relative margin unavailable at zero A mean; use absolute screen')
      stats.append(r)
     def corr(m):
      x=[b['metrics'][m]-a['metrics'][m] for a,b in rr];y=[b['metrics']['losSeconds']-a['metrics']['losSeconds'] for a,b in rr]
      try:return st.correlation(x,y)
      except st.StatisticsError:return None
     mechanisms.append(dict(**meta,commitmentHigherBSeeds=sum(b['metrics']['commitmentImbalance']>a['metrics']['commitmentImbalance'] for a,b in rr),meanBetterBTailWorseSeeds=sum(b['metrics']['losSeconds']<a['metrics']['losSeconds'] and b['metrics']['p95LosSeconds']>a['metrics']['p95LosSeconds'] for a,b in rr),correlationCommitmentDeltaLos=corr('commitmentImbalance'),correlationQueueImbalanceDeltaLos=corr('physicalQueueImbalance'),stepDisagreementA=st.mean(a['metrics']['stepDisagreementRate'] for a,b in rr),stepDisagreementB=st.mean(b['metrics']['stepDisagreementRate'] for a,b in rr),ownQueueIdleSeconds=sum(a['metrics']['feasibleOwnQueueIdleRoomSeconds']+b['metrics']['feasibleOwnQueueIdleRoomSeconds'] for a,b in rr)))
 for m in PRIMARY:
  fam=[r for r in stats if r['metric']==m];assert len(fam)==72
  for r,q in zip(fam,h.holm([r['pUnadjusted'] for r in fam])):r.update(pHolm=q,family=f'{stage}/{m}/72 cells',classification='inconclusive' if q>=.05 else 'A' if r['meanDelta']>0 else 'B')
 for w in WF:
  for p in PROFILES:
   for d in DELAYS:
    for lo,hi in read('experiment-config.json')['interactions']:
     for m in PRIMARY:
      vals=[[idx[(t,w,p,d,s,B)]['metrics'][m]-idx[(t,w,p,d,s,A)]['metrics'][m] for s in ss] for t in (lo,hi)];r=dict(stage=stage,workflow=w,processingProfile=p,delay=d,fromIntervalSeconds=lo,toIntervalSeconds=hi,metric=m,**h.compare(*vals));r['positiveContrastSeeds']=r.pop('aWins');r['negativeContrastSeeds']=r.pop('bWins');r.pop('percentageDifference');inter.append(r)
 for m in PRIMARY:
  fam=[r for r in inter if r['metric']==m];assert len(fam)==72
  for r,q in zip(fam,h.holm([r['pUnadjusted'] for r in fam])):r.update(pHolmExploratory=q)
 save(f'{stage}/results/paired-differences.json',pairs);save(f'{stage}/results/aggregated-metrics.json',stats);save(f'{stage}/results/interaction-contrasts.json',inter);save(f'{stage}/results/mechanisms.json',mechanisms)
 csvsave(f'{stage}/results/aggregated-metrics.csv',[{k:v for k,v in r.items() if k!='practicalSensitivity'} for r in stats]);csvsave(f'{stage}/results/interaction-contrasts.csv',inter)
 print(f'{stage}: {len(pairs)} pairs, 72 cells, 5 primary Holm families',flush=True)
if __name__=='__main__':analyze(sys.argv[1])

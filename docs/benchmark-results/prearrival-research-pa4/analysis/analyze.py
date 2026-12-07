from common import *
from metrics import calculate
def integrate():
 old=[r for r in load(V1/'raw-runs.json') if r['delay'] in DELAYS];new=read('raw/new-runs.json');assert len(old)==1080 and len(new)==2160
 refs=[]
 for row in old:
  refs.append(dict(**row,arrivalIntervalSeconds=10,workloadLabel='High',sourceExperiment='prearrival-research-v1',sourceInput=(V1/'inputs'/f'{ident(row)}.json.gz').relative_to(ROOT).as_posix(),sourceTrace=(V1/'traces'/f'{ident(row)}-{row["policy"]}.json.gz').relative_to(ROOT).as_posix()))
 save('raw/historical-references.json',refs);rows=refs+new;assert len({key(r) for r in rows})==3240
 derived=[]
 for i,row in enumerate(rows):
  tr=load(ROOT/row['sourceTrace']);inp=load(ROOT/row['sourceInput']);assert tr['fingerprint']==row['fingerprint']==inp['fingerprint']
  cached=HERE/'validation/verified-runs'/f'{row["arrivalIntervalSeconds"]}s-{ident(row)}-{row["policy"]}.json.gz'
  if cached.exists():
   data=load(cached);assert data['traceSha256']==sha(ROOT/row['sourceTrace']) and data['inputSha256']==sha(ROOT/row['sourceInput']);m,work=data['metrics'],data['workload']
  else:m,work=calculate(tr,inp)
  derived.append(dict(**{k:row[k] for k in ('arrivalIntervalSeconds','workloadLabel','sourceExperiment','sourceInput','sourceTrace','workflow','processingProfile','delay','seed','policy','fingerprint')},metrics=m,workload=work))
  if (i+1)%360==0:print(f'Derived metrics {i+1}/3240',flush=True)
 save('results/integrated-index.json',rows);save('results/run-metrics.json',derived)
 return derived
def statistics(rows):
 idx={key(r):r for r in rows};paired=[];summary=[];interaction=[];mechanisms=[];methods=PRIMARY+SECONDARY
 for interval in INTERVALS:
  for w in WF:
   for p in PROFILES:
    for d in DELAYS:
     base=(w,p,d);rr=[[idx[(interval,)+base+(s,pol)] for pol in (A,B)] for s in SEEDS]
     assert len(rr)==30
     for a,b in rr:
      assert a['fingerprint']==b['fingerprint'];delta={m:b['metrics'][m]-a['metrics'][m] for m in methods};close(delta['losSeconds'],5*delta['physicalWaitSeconds']);close(delta['totalIdleRoomSeconds'],10*delta['makespanSeconds'])
      paired.append(dict(arrivalIntervalSeconds=interval,workflow=w,processingProfile=p,delay=d,seed=a['seed'],delta=delta))
     for m in methods:
      aa=[a['metrics'][m] for a,b in rr];bb=[b['metrics'][m] for a,b in rr];comp=h.compare(aa,bb,m in ('throughputPerHour','utilizationPct'));marginref=st.mean(aa)
      summary.append(dict(arrivalIntervalSeconds=interval,workflow=w,processingProfile=p,delay=d,metric=m,**comp,standardizedPairedEffect=comp['meanDelta']/comp['sdDelta'] if comp['sdDelta'] else None,
       practicalSensitivity=[dict(kind=kind,threshold=x,margin=(marginref*x/100 if kind=='percentOfA' else x),meanWithin=abs(comp['meanDelta'])<=(marginref*x/100 if kind=='percentOfA' else x),ciWithin=comp['ci95Low']>=-(marginref*x/100 if kind=='percentOfA' else x) and comp['ci95High']<=(marginref*x/100 if kind=='percentOfA' else x)) for kind,values in [('percentOfA',[1,5,10]),('seconds',[30,60,300])] for x in values] if m in PRIMARY else []))
     def corr(x,y):
      try:return st.correlation(x,y)
      except st.StatisticsError:return None
     deltas=[{m:b['metrics'][m]-a['metrics'][m] for m in methods} for a,b in rr]
     mechanisms.append(dict(arrivalIntervalSeconds=interval,workflow=w,processingProfile=p,delay=d,
      commitmentHigherBSeeds=sum(x['commitmentImbalance']>0 for x in deltas),physicalQueueImbalanceHigherBSeeds=sum(x['physicalQueueImbalance']>0 for x in deltas),
      correlationCommitmentDeltaWithPhysicalWait=corr([x['commitmentImbalance'] for x in deltas],[x['physicalWaitSeconds'] for x in deltas]),
      correlationCommitmentDeltaWithLos=corr([x['commitmentImbalance'] for x in deltas],[x['losSeconds'] for x in deltas]),
      meanLowerBTailHigherBSeeds=sum(x['losSeconds']<0 and x['p95LosSeconds']>0 for x in deltas),
      stepDisagreementA=st.mean(a['metrics']['stepDisagreementRate'] for a,b in rr),stepDisagreementB=st.mean(b['metrics']['stepDisagreementRate'] for a,b in rr),
      meanIdleA=st.mean(a['metrics']['totalIdleRoomSeconds'] for a,b in rr),meanIdleB=st.mean(b['metrics']['totalIdleRoomSeconds'] for a,b in rr),
      interpretation='Descriptive paired-seed association; no causal mediation estimate. Idle comparisons include observation-window/drain effects.'))
 for m in PRIMARY:
  family=[r for r in summary if r['metric']==m];assert len(family)==54
  for r,q in zip(family,h.holm([r['pUnadjusted'] for r in family])):r.update(pHolm=q,holmFamily=f'{m}:54 cells',classification='inconclusive' if q>=.05 else 'A' if r['meanDelta']>0 else 'B')
 pairidx={(r['arrivalIntervalSeconds'],)+cell(r)+(r['seed'],):r for r in paired}
 for w in WF:
  for p in PROFILES:
   for d in DELAYS:
    for lo,hi in ((10,30),(10,60),(30,60)):
     for m in methods:
      aa=[pairidx[(lo,w,p,d,s)]['delta'][m] for s in SEEDS];bb=[pairidx[(hi,w,p,d,s)]['delta'][m] for s in SEEDS];comp=h.compare(aa,bb)
      comp['positiveContrastSeeds']=comp.pop('aWins');comp['negativeContrastSeeds']=comp.pop('bWins');comp.pop('percentageDifference')
      direction='reversed' if comp['meanA']*comp['meanB']<0 else 'weakened' if abs(comp['meanB'])<abs(comp['meanA']) else 'strengthened'
      interaction.append(dict(workflow=w,processingProfile=p,delay=d,fromIntervalSeconds=lo,toIntervalSeconds=hi,metric=m,**comp,descriptiveDirection=direction,interpretation='Within-seed difference of B-A policy effects; exploratory. CI crossing zero does not prove no interaction.'))
 for m in PRIMARY:
  fam=[r for r in interaction if r['metric']==m];assert len(fam)==54
  for r,q in zip(fam,h.holm([r['pUnadjusted'] for r in fam])):r.update(pHolmExploratory=q,holmFamily=f'Exploratory {m}:54 interaction contrasts')
 save('results/paired-comparisons.json',paired);save('results/aggregated-metrics.json',summary);save('results/holm-primary.json',[r for r in summary if r['metric'] in PRIMARY]);save('results/workload-interactions.json',interaction);save('results/mechanism-sensitivity.json',mechanisms)
 csvsave('results/aggregated-metrics.csv',[{k:v for k,v in r.items() if k!='practicalSensitivity'} for r in summary]);csvsave('results/workload-interactions.csv',interaction)
 print('54 cells, 1620 pairs and within-seed interaction tables complete',flush=True)
if __name__=='__main__':statistics(integrate() if len(sys.argv)<2 or sys.argv[1]!='statistics' else read('results/run-metrics.json'))

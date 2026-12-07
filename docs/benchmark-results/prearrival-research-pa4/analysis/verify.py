from common import *
from verify_events import verify
def events():
 rows=read('results/run-metrics.json');assert len(rows)==3240 and len({key(r) for r in rows})==3240;count=0;values=[]
 for i,row in enumerate(rows):
  inp=load(ROOT/row['sourceInput']);tr=load(ROOT/row['sourceTrace']);interval=row['arrivalIntervalSeconds']
  old=load(V1/'inputs'/f'{ident(row)}.json.gz')
  assert inp['delaysMs']==old['delaysMs'] and inp['scenario']['steps']==old['scenario']['steps'] and inp['scenario']['rooms']==old['scenario']['rooms']
  for p,orig in zip(inp['scenario']['patients'],old['scenario']['patients']):assert p['id']==orig['id'] and p['serviceDurationsMs']==orig['serviceDurationsMs']
  material={k:inp[k] for k in ('scenario','delay','delaysMs')};assert hashlib.sha256(json.dumps(material,separators=(',',':'),ensure_ascii=False).encode()).hexdigest()==row['fingerprint']
  cached=HERE/'validation/verified-runs'/f'{interval}s-{ident(row)}-{row["policy"]}.json.gz'
  if cached.exists():
   prior=load(cached);assert prior['traceSha256']==sha(ROOT/row['sourceTrace']) and prior['inputSha256']==sha(ROOT/row['sourceInput']);mm,n=prior['independent'],prior['eventCount']
   for k,v in mm.items():close(v,row['metrics'][k])
  else:mm,n=verify(tr,inp,interval,row['metrics'])
  count+=n;values.append(dict(key=list(key(row)),metrics=mm))
  if (i+1)%180==0:print(f'Independent raw-event verification {i+1}/3240',flush=True)
 assert count==15228000
 save('validation/independently-recomputed-metrics.json.gz',values);save('validation/event-verification.json',dict(status='PASS',runs=3240,events=count,visits=324000,serviceSteps=1620000,rngParityCheckedAcrossIntervals=True,source='Raw events and independent FIFO/membership/selector reconstruction; does not call analysis metric implementation'))
def independent_p(t,df=29):
 lower=math.atan(abs(t)/math.sqrt(df));upper=math.pi/2;n=8192;step=(upper-lower)/n
 constant=2*math.exp(math.lgamma((df+1)/2)-math.lgamma(df/2))/math.sqrt(math.pi)
 return constant*step/3*(math.cos(lower)**(df-1)+math.cos(upper)**(df-1)+sum((4 if i%2 else 2)*math.cos(lower+i*step)**(df-1) for i in range(1,n)))
def interval(r,aa,bb):
 dd=[y-x for x,y in zip(aa,bb)];avg=sum(dd)/30;sd=math.sqrt(sum((x-avg)**2 for x in dd)/29);half=2.045229642132753*sd/math.sqrt(30)
 for k,v in [('meanA',sum(aa)/30),('meanB',sum(bb)/30),('meanDelta',avg),('sdDelta',sd),('ci95Low',avg-half),('ci95High',avg+half)]:close(r[k],v)
 pv=independent_p(avg/(sd/math.sqrt(30))) if sd else 1 if avg==0 else 0
 assert math.isclose(pv,r['pUnadjusted'],rel_tol=2e-7,abs_tol=1e-240),(pv,r['pUnadjusted'])
 assert r['n']==30 and r.get('aWins',r.get('positiveContrastSeeds'))+r.get('bWins',r.get('negativeContrastSeeds'))+r['ties']==30
 if 'aWins' in r:
  higher=r['metric'] in ('throughputPerHour','utilizationPct')
  assert r['aWins']==sum(x< -1e-9 if higher else x>1e-9 for x in dd) and r['bWins']==sum(x>1e-9 if higher else x< -1e-9 for x in dd)
 else:
  assert r['positiveContrastSeeds']==sum(x>1e-9 for x in dd) and r['negativeContrastSeeds']==sum(x< -1e-9 for x in dd)
def stats():
 rows=read('results/run-metrics.json');idx={key(r):r for r in rows};paired=read('results/paired-comparisons.json');assert len(paired)==1620
 for r in paired:
  aa,bb=[idx[(r['arrivalIntervalSeconds'],)+cell(r)+(r['seed'],p)]['metrics'] for p in (A,B)]
  for m,v in r['delta'].items():close(v,bb[m]-aa[m])
  close(r['delta']['losSeconds'],5*r['delta']['physicalWaitSeconds'])
 summary=read('results/aggregated-metrics.json');interactions=read('results/workload-interactions.json');count=0
 for r in summary:
  aa,bb=[[idx[(r['arrivalIntervalSeconds'],)+cell(r)+(s,p)]['metrics'][r['metric']] for s in SEEDS] for p in (A,B)];interval(r,aa,bb);count+=1
 for r in interactions:
  vv=[]
  for spacing in (r['fromIntervalSeconds'],r['toIntervalSeconds']):vv.append([idx[(spacing,)+cell(r)+(s,B)]['metrics'][r['metric']]-idx[(spacing,)+cell(r)+(s,A)]['metrics'][r['metric']] for s in SEEDS])
  interval(r,*vv);count+=1
 for group,field in [(summary,'pHolm'),(interactions,'pHolmExploratory')]:
  for m in PRIMARY:
   fam=sorted([r for r in group if r['metric']==m],key=lambda r:r['pUnadjusted']);assert len(fam)==54
   for i,r in enumerate(fam):close(r[field],min(1,max((54-j)*fam[j]['pUnadjusted'] for j in range(i+1))))
 for spacing in INTERVALS:
  for w in WF:
   for p in PROFILES:
    for d in DELAYS:assert len([r for r in paired if (r['arrivalIntervalSeconds'],)+cell(r)==(spacing,w,p,d)])==30
 # Cross-check historical derived metrics against PA-3 definitions.
 old={h.runkey(r):r for r in load(P3/'results/run-metrics.json')}
 mapping={'commitmentImbalance':'commitmentImbalance','physicalQueueImbalance':'physicalQueueImbalance','p95LosSeconds':'losP95Seconds','p95CompletionSeconds':'completionP95Seconds','stepDisagreementRate':'stepDisagreementRate','roomOnlyDisagreementRate':'roomOnlyDisagreementRate','totalIdleRoomSeconds':'totalIdleRoomSeconds'}
 for r in rows:
  if r['arrivalIntervalSeconds']==10:
   for new,prior in mapping.items():close(r['metrics'][new],old[h.runkey(r)][prior])
 save('validation/statistics-verification.json',dict(status='PASS',pairs=1620,cells=54,seedsPerCell=30,statisticalRows=count,primaryHolmValues=270,exploratoryInteractionHolmValues=270,interactionRows=len(interactions),historicalPa3DefinitionsMatched=True,pValueMethod='Independent transformed Student-t tail quadrature, not incomplete beta'))
 print(f'Independent statistical verification PASS: {count} intervals/p-values and 540 Holm values',flush=True)
if __name__=='__main__':{'events':events,'statistics':stats}[sys.argv[1]]()

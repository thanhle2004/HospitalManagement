from common import *
from concurrent.futures import ThreadPoolExecutor
def pvalue(t,df):
 lo=math.atan(abs(t)/math.sqrt(df));hi=math.pi/2;n=8192;step=(hi-lo)/n;constant=2*math.exp(math.lgamma((df+1)/2)-math.lgamma(df/2))/math.sqrt(math.pi)
 return constant*step/3*(math.cos(lo)**(df-1)+math.cos(hi)**(df-1)+sum((4 if i%2 else 2)*math.cos(lo+i*step)**(df-1) for i in range(1,n)))
def critical(df):
 lo,hi=0.,10.
 for _ in range(45):
  mid=(lo+hi)/2
  if pvalue(mid,df)>.05:lo=mid
  else:hi=mid
 return (lo+hi)/2
def interval(row,aa,bb,tcrit):
 dd=[b-a for a,b in zip(aa,bb)];n=len(dd);avg=sum(dd)/n;sd=(sum((x-avg)**2 for x in dd)/(n-1))**.5;half=tcrit*sd/n**.5
 for k,v in [('meanA',sum(aa)/n),('meanB',sum(bb)/n),('meanDelta',avg),('sdDelta',sd),('ci95Low',avg-half),('ci95High',avg+half)]:close(row[k],v)
 p=pvalue(avg/(sd/n**.5),n-1) if sd else 1 if avg==0 else 0
 assert math.isclose(row['pUnadjusted'],p,rel_tol=3e-7,abs_tol=1e-220),(p,row['pUnadjusted'])
 positive=sum(v>1e-9 for v in dd);negative=sum(v< -1e-9 for v in dd)
 assert row['ties']==n-positive-negative
 if 'aWins' in row:
  high=row['metric'] in ('throughputPerHour','utilizationPct');assert row['aWins']==(negative if high else positive) and row['bWins']==(positive if high else negative)
 else:assert row['positiveContrastSeeds']==positive and row['negativeContrastSeeds']==negative
def verify(stage):
 ss=seeds(stage);n=len(ss);rows=read(f'{stage}/results/run-metrics.json');idx={key(r):r for r in rows};assert len(idx)==72*n*2
 tcrit=critical(n-1);stats=read(f'{stage}/results/aggregated-metrics.json');inter=read(f'{stage}/results/interaction-contrasts.json')
 raw=read(f'{stage}/raw/run-index.json');assert {key(r) for r in raw}==set(idx)
 for t in INTERVALS:
  for w in WF:
   for p in PROFILES:
    for d in DELAYS:
     for seed in ss:
      a,b=[idx[(t,w,p,d,seed,pol)] for pol in (A,B)];assert a['fingerprint']==b['fingerprint']
      ia,ib=[load(ROOT/r['sourceInput']) for r in (a,b)];assert ia==ib
      baseline=idx[(150,w,p,d,seed,A)];other=load(ROOT/baseline['sourceInput']);assert ia['delaysMs']==other['delaysMs'] and ia['scenario']['steps']==other['scenario']['steps'] and ia['scenario']['rooms']==other['scenario']['rooms']
      for pa,pb in zip(ia['scenario']['patients'],other['scenario']['patients']):assert pa['id']==pb['id'] and pa['serviceDurationsMs']==pb['serviceDurationsMs']
      for r in (a,b):
       assert sha(ROOT/r['sourceTrace'])==r['traceSha256'];close(r['metrics']['losSeconds'],5*r['metrics']['physicalWaitSeconds']+(r['workload']['actualServiceSeconds']+sum(ia['delaysMs'].values())/1000)/100)
       for svc in r['services']:close(svc['nominalOfferedLoad'],svc['expectedSeconds']/(svc['roomCount']*t))
 for r in stats:
  aa,bb=[[idx[(r['arrivalIntervalSeconds'],)+cell(r)+(s,pol)]['metrics'][r['metric']] for s in ss] for pol in (A,B)];interval(r,aa,bb,tcrit)
 for r in inter:
  vals=[[idx[(t,)+cell(r)+(s,B)]['metrics'][r['metric']]-idx[(t,)+cell(r)+(s,A)]['metrics'][r['metric']] for s in ss] for t in (r['fromIntervalSeconds'],r['toIntervalSeconds'])];interval(r,*vals,tcrit)
 for group,field in ((stats,'pHolm'),(inter,'pHolmExploratory')):
  for m in PRIMARY:
   fam=sorted([r for r in group if r['metric']==m],key=lambda r:r['pUnadjusted']);assert len(fam)==72
   for i,r in enumerate(fam):close(r[field],min(1,max((72-j)*fam[j]['pUnadjusted'] for j in range(i+1))))
 registry=read('seed-registry.json');sets=[set(registry[x]['seeds']) for x in ('exploratory','confirmatory','validation')];assert all(not sets[i]&sets[j] for i in range(3) for j in range(i))
 sample_vectors=[]
 for seed in ss:
  inp=load(ROOT/idx[(150,'INDEPENDENT','HOMOGENEOUS','S3',seed,A)]['sourceInput'])
  sample_vectors.append(hashlib.sha256(json.dumps([[p['serviceDurationsMs'] for p in inp['scenario']['patients']],inp['delaysMs']],sort_keys=True).encode()).hexdigest())
 assert len(set(sample_vectors))==n
 save(f'{stage}/validation/statistics.json',dict(status='PASS',runs=len(rows),pairs=72*n,cells=72,seedsPerCell=n,primaryHolmValues=360,interactionHolmValues=360,statisticalRows=len(stats)+len(inter),independentTCritical=tcrit,exactSampleParity=True,seedDisjointness=True,distinctSeedSampleVectors=n,rngCaveat='Distinct deterministic keyed sample vectors support seed isolation, not a mathematical guarantee of independent random streams'))
 print(f'{stage} statistics and parity PASS',flush=True)
def integrity():
 baseline=read('validation/protected-before.json')
 with ThreadPoolExecutor(max_workers=8) as pool:
  for r,digest in zip(baseline,pool.map(sha,[ROOT/r['path'] for r in baseline])):assert digest==r['sha256'],r['path']
 save('validation/integrity-after.json',dict(status='PASS',protectedOriginalFiles=len(baseline),changedOriginalFiles=[]))
 print(f'Protected {len(baseline)} original files unchanged',flush=True)
if __name__=='__main__':integrity() if sys.argv[1]=='integrity' else verify(sys.argv[1])

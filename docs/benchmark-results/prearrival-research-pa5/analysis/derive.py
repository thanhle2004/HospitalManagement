from common import *
from collections import Counter,defaultdict
def capacity_metrics(trace,inp):
 m,work=oldmetrics.calculate(trace,inp)
 for name in ('terminalFirstStartSeconds','terminalPhysicalWaitSeconds'):m.pop(name,None)
 events=trace['events'];q=0;last=0;hist=Counter()
 for e in events:
  hist[q]+=e['t']-last;last=e['t']
  if e['type']=='QUEUE_ENTER':q+=1
  elif e['type']=='SERVICE_START':q-=1
 total=sum(hist.values());cum=0
 for size,duration in sorted(hist.items()):
  cum+=duration
  if cum>=.95*total:m['queueLengthP95']=size;break
 m['drainSeconds']=work['drainAfterLastArrivalSeconds'];services=[]
 for step in inp['scenario']['steps']:
  names=step['rooms'];records=[r for r in trace['records'] if r['step']==step['id']];busy=sum(r['end']-r['start'] for r in records)
  services.append(dict(service=step['id'],roomCount=len(names),expectedSeconds=step['expectedAverageProcessTimeSeconds'],nominalOfferedLoad=step['expectedAverageProcessTimeSeconds']/(len(names)*inp['arrivalIntervalSeconds']),busyFraction=busy/(len(names)*trace['windowMs']),meanPhysicalWaitSeconds=st.mean((r['start']-r['checked'])/1000 for r in records),maxPhysicalWaitSeconds=max((r['start']-r['checked'])/1000 for r in records)))
 # Independent queue occupancy sweep from completed-step intervals, not the event-count implementation above.
 changes=defaultdict(int)
 for r in trace['records']:changes[r['checked']]+=1;changes[r['start']]-=1
 changes[0]+=0;changes[trace['windowMs']]+=0
 qq=0;prior=0;hist2=Counter()
 for t,delta in sorted(changes.items()):hist2[qq]+=t-prior;qq+=delta;prior=t
 assert all(hist2[k]==hist[k] for k in set(hist)|set(hist2));assert qq==0
 return m,work,services,dict(hist)

def verify_stage(stage,watch=False):
 import time
 directory=HERE/stage/'raw/traces';seen=set();count=0;expected=48 if stage=='fixtures' else 1440 if stage=='exploratory' else 4320
 while True:
  files=sorted(directory.glob('*.json.gz'))
  for path in files:
   if path.name in seen:continue
   seen.add(path.name);tr=load(path);inp=load(HERE/stage/'raw/inputs'/(path.name.split('-SYSTEM_')[0]+'.json.gz'));t=tr['arrivalIntervalSeconds'];seed=tr['seed']
   assert seed in seeds('validation' if stage=='fixtures' else stage)
   assert t in INTERVALS and tr['policy'] in (A,B)
   assert tr['configurationHash']==sha(HERE/'experiment-config.json')
   material={k:inp[k] for k in ('scenario','delay','delaysMs')};assert hashlib.sha256(json.dumps(material,separators=(',',':'),ensure_ascii=False).encode()).hexdigest()==tr['fingerprint']==inp['fingerprint']
   fn=path.name;cache=HERE/stage/'validation/verified-runs'/fn
   if cache.exists():
    r=load(cache);assert r['traceSha256']==sha(path)
   else:
    m,work,services,hist=capacity_metrics(tr,inp);ind,n=oldverify.verify(tr,inp,t,m)
    r=dict(stage=stage,arrivalIntervalSeconds=t,workflow=tr['workflow'],processingProfile=tr['processingProfile'],delay=tr['delay'],seed=seed,policy=tr['policy'],fingerprint=tr['fingerprint'],metrics=m,workload=work,services=services,queueDurationHistogramMs=hist,independentMetrics=ind,eventCount=n,sourceTrace=path.relative_to(ROOT).as_posix(),traceSha256=sha(path),sourceInput=(HERE/stage/'raw/inputs'/(path.name.split('-SYSTEM_')[0]+'.json.gz')).relative_to(ROOT).as_posix())
    save(f'{stage}/validation/verified-runs/{fn}',r)
   count+=1
   if count%120==0:print(f'{stage}: independently verified {count}/{expected}',flush=True)
  if count==expected:break
  assert count<expected
  if not watch:raise AssertionError((count,expected))
  time.sleep(5)
 rows=[load(p) for p in sorted((HERE/stage/'validation/verified-runs').glob('*.json.gz'))];assert len(rows)==expected and len({key(r) for r in rows})==expected
 save(f'{stage}/results/run-metrics.json',rows)
 save(f'{stage}/validation/events.json',dict(status='PASS',runs=expected,events=sum(r['eventCount'] for r in rows),visits=expected*100,steps=expected*500,independentQueueP95=True,independentSelectors=True,sequentialStepDivergence=0))
 print(f'{stage} event verification PASS',flush=True)
if __name__=='__main__':verify_stage(sys.argv[1],'--watch' in sys.argv)

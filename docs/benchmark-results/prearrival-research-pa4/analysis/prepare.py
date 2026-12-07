"""Read and independently verify completed trace files while simulations finish."""
import time
from common import *
from metrics import calculate
from verify_events import verify
old=[r for r in load(V1/'raw-runs.json') if r['delay'] in DELAYS]
pending=[]
for r in old:pending.append((10,V1/'traces'/f'{ident(r)}-{r["policy"]}.json.gz',V1/'inputs'/f'{ident(r)}.json.gz'))
seen=set();total=0
while True:
 pending.extend((int(p.name.split('s-')[0]),p,HERE/'raw/inputs'/(p.name.split('-SYSTEM_')[0]+'.json.gz')) for p in sorted((HERE/'raw/traces').glob('*.json.gz')) if str(p) not in seen)
 for interval,tracepath,inputpath in pending:
  if str(tracepath) in seen:continue
  seen.add(str(tracepath));tr=load(tracepath);inp=load(inputpath);fn=f'{interval}s-{ident(tr)}-{tr["policy"]}.json.gz';cache=HERE/'validation/verified-runs'/fn
  th,ih=sha(tracepath),sha(inputpath)
  if cache.exists():
   cached=load(cache);assert cached['traceSha256']==th and cached['inputSha256']==ih
  else:
   historical=load(V1/'inputs'/f'{ident(tr)}.json.gz');assert inp['delaysMs']==historical['delaysMs'] and inp['scenario']['steps']==historical['scenario']['steps'] and inp['scenario']['rooms']==historical['scenario']['rooms']
   for p,orig in zip(inp['scenario']['patients'],historical['scenario']['patients']):assert p['id']==orig['id'] and p['serviceDurationsMs']==orig['serviceDurationsMs']
   material={k:inp[k] for k in ('scenario','delay','delaysMs')};assert hashlib.sha256(json.dumps(material,separators=(',',':'),ensure_ascii=False).encode()).hexdigest()==tr['fingerprint']
   metrics,workload=calculate(tr,inp);independent,eventcount=verify(tr,inp,interval,metrics)
   save('validation/verified-runs/'+fn,dict(traceSha256=th,inputSha256=ih,metrics=metrics,workload=workload,independent=independent,eventCount=eventcount,method='Separate recorded-row metric calculation and independent raw-event FIFO/selector/DAG reconstruction'))
  total+=1
  if total%180==0:print(f'Completed-trace independent verification {total}/3240',flush=True)
 pending=[]
 if total==3240:break
 if total>3240:raise AssertionError('Extra traces')
 time.sleep(5)
print('All 3240 traces independently verified',flush=True)

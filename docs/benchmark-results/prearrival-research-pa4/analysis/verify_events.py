"""Independent raw-event verifier. Does not call metrics.calculate or simulator code."""
from collections import deque
from common import *
def verify(trace,inp,interval,derived=None):
 sc=inp['scenario'];patients={p['id']:p for p in sc['patients']};steps={s['id']:s for s in sc['steps']};rn=[r['id'] for r in sc['rooms']];rdef={r['id']:r for r in sc['rooms']}
 assert len(patients)==100 and len(steps)==5 and len(rn)==10
 arrivals={};done={};rec={};status={};active={};pre={r:set() for r in rn};queue={r:deque() for r in rn};busy={r:None for r in rn};prev=0;di=0;pg=qg=prearea=qarea=idlepre=ownidle=busyarea=0;globalpeak=0
 for e in trace['events']:
  t=e['t'];p=e['patient'];typ=e['type'];assert t>=prev and p in patients;dt=t-prev
  if dt:
   pg+=sum(abs(len(pre[rn[i]])-len(pre[rn[i+1]])) for i in range(0,10,2))*dt/5
   qg+=sum(abs(len(queue[rn[i]])-len(queue[rn[i+1]])) for i in range(0,10,2))*dt/5
   prearea+=sum(map(len,pre.values()))*dt;qarea+=sum(map(len,queue.values()))*dt
   idlepre+=sum(busy[r] is None and bool(pre[r]) for r in rn)*dt;ownidle+=sum(busy[r] is None and bool(queue[r]) for r in rn)*dt;busyarea+=sum(busy[r] is not None for r in rn)*dt
  prev=t
  if typ=='VISIT_ARRIVAL':assert p not in arrivals and t==patients[p]['arrivalTimeMs']==(int(p[1:])-1)*interval*1000;arrivals[p]=t
  if 'step' not in e:
   if typ=='VISIT_COMPLETE':assert p not in done and p not in active and all(status.get((p,s))=='DONE' for s in steps);done[p]=t
   continue
  s=e['step'];k=(p,s);r=e.get('room');v=rec.setdefault(k,{})
  if typ=='READY':
   assert k not in status and all(status.get((p,d))=='DONE' for d in steps[s]['dependencies']);assert t==max((rec[p,d]['end'] for d in steps[s]['dependencies']),default=arrivals[p]);v['ready']=t;status[k]='READY'
  elif typ=='ASSIGNED':
   assert p not in active and status[k]=='READY' and rdef[r]['serviceId']==s
   # Independent candidate enumeration and lexicographic tie calculation.
   ready=[ss for ss in steps if status.get((p,ss))=='READY'];choices=[]
   for pol in (A,B):
    candidates=[]
    for si,ss in enumerate(steps):
     if ss not in ready:continue
     for ri,room in enumerate(sc['rooms']):
      if room['serviceId']!=ss:continue
      name=room['id'];eta=(len(queue[name])+int(busy[name] is not None)+(len(pre[name]) if pol==A else 0))*room['expectedAverageProcessTimeSeconds']
      candidates.append(((eta,si+1,room['sortOrder'],(int(p[1:])-1)*5+si+1,ri+1),ss,name))
    choices.append(min(candidates)[1:])
   actual,shadow=choices if trace['policy']==A else choices[::-1];d=trace['decisions'][di];di+=1
   assert (d['t'],d['patient'],d['step'],d['room'])==(t,p,s,r) and actual==(s,r) and shadow==(d['alternateStep'],d['alternateRoom'])
   if sc['workflow']=='SEQUENTIAL':assert len(ready)==1 and actual[0]==shadow[0]
   status[k]='ASSIGNED';active[p]=k;pre[r].add(k);v.update(assigned=t,room=r)
  elif typ=='QR_ISSUED':assert status[k]=='ASSIGNED';v['qr']=t
  elif typ=='PHYSICAL_ARRIVAL':assert 'qr' in v;v['physical']=t
  elif typ=='QR_CONSUMED':assert v['physical']==t;v['consumed']=t
  elif typ=='CHECKED_IN':assert status[k]=='ASSIGNED' and v['consumed']==t and v['room']==r;pre[r].remove(k);status[k]='CHECKED';v['checked']=t
  elif typ=='QUEUE_ENTER':assert status[k]=='CHECKED' and v['checked']==t;queue[r].append(k);v['queue']=t
  elif typ=='SERVICE_START':
   globalpeak=max(globalpeak,sum(map(len,queue.values())))
   assert busy[r] is None and queue[r].popleft()==k and status[k]=='CHECKED' and v['queue']<=t;busy[r]=k;v['start']=t;status[k]='BUSY'
  elif typ=='SERVICE_COMPLETE':
   assert busy[r]==k and active.pop(p)==k and status[k]=='BUSY';busy[r]=None;v['end']=t;status[k]='DONE'
   assert t-v['start']==patients[p]['serviceDurationsMs'][s] and v['checked']-v['assigned']==inp['delaysMs'][p+'/'+s]
 assert len(done)==100 and len(rec)==500 and di==500 and not active and all(not pre[r] and not queue[r] and busy[r] is None for r in rn)
 assert len(trace['records'])==500 and len({(r['patient'],r['step']) for r in trace['records']})==500
 for row in trace['records']:
  for f in ('ready','assigned','checked','start','end','room'):assert row[f]==rec[row['patient'],row['step']][f]
 waits=sorted((v['start']-v['queue'])/1000 for v in rec.values());los=sorted((done[p]-arrivals[p])/1000 for p in arrivals);win=(max(done.values())-min(arrivals.values()))/1000
 nearest=lambda v:sorted(v)[math.ceil(.95*len(v))-1]
 out=dict(physicalWaitSeconds=sum(waits)/500,p95PhysicalWaitSeconds=nearest(waits),losSeconds=sum(los)/100,p95LosSeconds=nearest(los),readyToServiceSeconds=sum((v['start']-v['ready'])/1000 for v in rec.values())/500,throughputPerHour=100*3600/win,utilizationPct=100*busyarea/(1000*10*win),makespanSeconds=win,p95CompletionSeconds=nearest(list(done.values()))/1000,commitmentImbalance=pg/(win*1000),physicalQueueImbalance=qg/(win*1000),totalIdleRoomSeconds=10*win-busyarea/1000,idleWithCommitmentsRoomSeconds=idlepre/1000,meanPhysicalQueueLength=qarea/(win*1000),meanPrearrivalCount=prearea/(win*1000),maxPhysicalQueueLength=globalpeak)
 assert ownidle==0
 for p in patients:
  pp=sorted([v for (pat,s),v in rec.items() if pat==p],key=lambda v:v['assigned']);assert pp[0]['assigned']==arrivals[p]
  assert all(pp[j]['end']==pp[j+1]['assigned'] for j in range(4))
  assert done[p]-arrivals[p]==sum(v['end']-v['assigned'] for v in pp)
 for k in out:
  if k in trace['metrics']:close(out[k],trace['metrics'][k])
  if derived is not None and k in derived:close(out[k],derived[k])
 close(win*1000,trace['windowMs'])
 for room in trace['rooms']:
  records=[v for v in rec.values() if v['room']==room['id']];assert room['assignments']==len(records);close(room['busyMs'],sum(v['end']-v['start'] for v in records))
 return out,len(trace['events'])

if __name__=='__main__':
 stage=sys.argv[1]
 if stage=='preflight':
  rows=read('raw/new-runs.json');assert len(rows)==4;count=0
  for row in rows:
   inp=load(ROOT/row['sourceInput']);tr=load(ROOT/row['sourceTrace']);_,n=verify(tr,inp,row['arrivalIntervalSeconds']);count+=n
  save('validation/preflight-events.json',dict(status='PASS',runs=4,events=count,checks=['arrival spacing','500 completed steps','100 completed visits','DAG','QR','FIFO','unique active assignment','durations/delays','original selectors and ties','metrics'],benchmarkRunsRetained=True));print('Independent preflight PASS',flush=True)

"""Analysis metrics computed from recorded completed-step rows and count integrals."""
from common import *
def calculate(trace,inp):
 rr=trace['records'];events=trace['events'];sc=inp['scenario'];window=trace['windowMs'];rooms=sc['rooms'];names=[r['id'] for r in rooms];ri={r:i for i,r in enumerate(names)}
 arrivals={e['patient']:e['t'] for e in events if e['type']=='VISIT_ARRIVAL'};done={e['patient']:e['t'] for e in events if e['type']=='VISIT_COMPLETE'}
 waits=[(r['start']-r['checked'])/1000 for r in rr];los=[(done[p]-arrivals[p])/1000 for p in arrivals];busy=sum(r['end']-r['start'] for r in rr)/1000
 m=dict(trace['metrics']);m.update(physicalWaitSeconds=st.mean(waits),p95PhysicalWaitSeconds=h.percentile(waits,.95),losSeconds=st.mean(los),p95LosSeconds=h.percentile(los,.95),readyToServiceSeconds=st.mean((r['start']-r['ready'])/1000 for r in rr),makespanSeconds=window/1000,p95CompletionSeconds=h.percentile(list(done.values()),.95)/1000,totalIdleRoomSeconds=10*window/1000-busy)
 pp=[0]*10;qq=[0]*10;bb=[0]*10;last=0;pg=qg=idlepre=idleq=0;areas=[0]*10
 for e in events:
  t=e['t'];dt=t-last
  if dt:
   pg+=sum(abs(pp[i]-pp[i+1]) for i in range(0,10,2))/5*dt;qg+=sum(abs(qq[i]-qq[i+1]) for i in range(0,10,2))/5*dt
   idlepre+=sum(bb[i]==0 and pp[i]>0 for i in range(10))*dt;idleq+=sum(bb[i]==0 and qq[i]>0 for i in range(10))*dt
   for i in range(10):areas[i]+=bb[i]*dt
  last=t
  if 'room' not in e:continue
  i=ri[e['room']]
  if e['type']=='ASSIGNED':pp[i]+=1
  elif e['type']=='CHECKED_IN':pp[i]-=1;qq[i]+=1
  elif e['type']=='SERVICE_START':qq[i]-=1;bb[i]+=1
  elif e['type']=='SERVICE_COMPLETE':bb[i]-=1
 assert not any(pp+qq+bb)
 dd=trace['decisions'];m.update(commitmentImbalance=pg/window,physicalQueueImbalance=qg/window,idleWithCommitmentsRoomSeconds=idlepre/1000,feasibleOwnQueueIdleRoomSeconds=idleq/1000,
  stepDisagreementRate=st.mean(d['step']!=d['alternateStep'] for d in dd),roomDisagreementRate=st.mean(d['room']!=d['alternateRoom'] for d in dd),roomOnlyDisagreementRate=st.mean(d['step']==d['alternateStep'] and d['room']!=d['alternateRoom'] for d in dd),
  assignmentCountGap=st.mean(abs(sum(r['room']==names[i] for r in rr)-sum(r['room']==names[i+1] for r in rr)) for i in range(0,10,2)),
  slowServiceFirstStartSeconds=min(r['start'] for r in rr if r['step']=='SERVICE_D')/1000,
  terminalFirstStartSeconds=min(r['start'] for r in rr if r['step']=='SERVICE_E')/1000,
  terminalPhysicalWaitSeconds=st.mean((r['start']-r['checked'])/1000 for r in rr if r['step']=='SERVICE_E'))
 interval=inp.get('arrivalIntervalSeconds',10);expected=sum(s['expectedAverageProcessTimeSeconds'] for s in sc['steps'])
 loadmetrics=dict(arrivalRatePerHour=3600/interval,empiricalInterarrivalRatePerHour=(len(arrivals)-1)*3600000/(max(arrivals.values())-min(arrivals.values())),arrivalSpanSeconds=(max(arrivals.values())-min(arrivals.values()))/1000,
  offeredAggregateLoad=expected/(10*interval),offeredBottleneckLoad=max(s['expectedAverageProcessTimeSeconds'] for s in sc['steps'])/(2*interval),realizedWorkOfferedLoad=busy/100/(10*interval),
  roomBusyFractions={r:areas[i]/window for i,r in enumerate(names)},actualServiceSeconds=busy,drainAfterLastArrivalSeconds=(max(done.values())-max(arrivals.values()))/1000)
 return m,loadmetrics

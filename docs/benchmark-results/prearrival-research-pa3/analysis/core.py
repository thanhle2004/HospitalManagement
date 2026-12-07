"""PA-3: reconstruct archived states only. Never import or execute a simulator."""
import argparse
import bisect
import csv
import gzip
import hashlib
import importlib.util
import json
import math
import statistics as st
import sys
from collections import Counter, defaultdict
from pathlib import Path

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parents[1]
ROOT = HERE.parents[2]
V1 = HERE.parent / 'prearrival-research-v1'
PA2 = HERE.parent / 'prearrival-research-pa2'
spec = importlib.util.spec_from_file_location('pa2_readonly_helpers', PA2/'analysis.py')
helper = importlib.util.module_from_spec(spec)
spec.loader.exec_module(helper)  # definitions only; no __main__ execution
A, B = helper.A, helper.B
WORKFLOWS, PROFILES, DELAYS, SEEDS = helper.WORKFLOWS, helper.PROFILES, helper.DELAYS, helper.SEEDS
CELLS = [(w,p,d) for w in WORKFLOWS for p in PROFILES for d in DELAYS]
load, close, percentile, cell, runkey, ident = helper.load, helper.close, helper.percentile, helper.cell, helper.runkey, helper.ident

def outpath(name):
    p=(HERE/name).resolve(); assert p.is_relative_to(HERE)
    p.parent.mkdir(parents=True,exist_ok=True); return p

def save(name,obj):
    p=outpath(name)
    if p.suffix=='.gz':
        with p.open('wb') as f:
            with gzip.GzipFile(filename='',mode='wb',fileobj=f,mtime=0) as z: z.write(json.dumps(obj,separators=(',',':'),allow_nan=False).encode())
    else: p.write_text(json.dumps(obj,indent=2,allow_nan=False)+'\n',encoding='utf-8')

def csvsave(name,rows):
    with outpath(name).open('w',newline='',encoding='utf-8') as f:
        w=csv.DictWriter(f,fieldnames=list(rows[0]));w.writeheader();w.writerows(rows)

def sha(p): return hashlib.sha256(Path(p).read_bytes()).hexdigest()

def paired(aa,bb):
    r=helper.compare(aa,bb)
    # PA-3 adds exploratory intervals and sign counts, not another set of hypothesis tests.
    for k in ('pUnadjusted','tStatistic','bWins','aWins'): r.pop(k)
    dd=[b-a for a,b in zip(aa,bb)]
    r.update(positiveSeeds=sum(x>1e-9 for x in dd),negativeSeeds=sum(x< -1e-9 for x in dd),interpretation='Exploratory unadjusted 95% paired t interval; no formal significance declaration')
    return r

def correlation(x,y):
    if st.pstdev(x)==0 or st.pstdev(y)==0: return None
    mx,my=st.mean(x),st.mean(y)
    return sum((a-mx)*(b-my) for a,b in zip(x,y))/math.sqrt(sum((a-mx)**2 for a in x)*sum((b-my)**2 for b in y))

def paths_from_dag(steps):
    definitions={s['id']:s for s in steps}; children={s:[] for s in definitions}
    for s in steps:
        for dep in s['dependencies']: assert dep in definitions; children[dep].append(s['id'])
    roots=[s for s in definitions if not definitions[s]['dependencies']]; sinks=[s for s in definitions if not children[s]]
    paths=[]
    def visit(s,path):
        assert s not in path,'Cycle in archived DAG'
        path=path+[s]
        if not children[s]: paths.append(path)
        else:
            for child in children[s]: visit(child,path)
    for root in roots: visit(root,[])
    assert set(x for path in paths for x in path)==set(definitions)
    expected=[sum(definitions[s]['expectedAverageProcessTimeSeconds'] for s in path) for path in paths]
    return dict(steps=steps,roots=roots,sinks=sinks,paths=paths,structuralCriticalExpectedSeconds=max(expected),
                structuralCriticalPaths=[p for p,w in zip(paths,expected) if w==max(expected)],
                mergeSteps=[s for s in definitions if len(definitions[s]['dependencies'])>1])

def audit():
    baseline=HERE/'validation/protected-before.json'
    if not baseline.exists():
        files=set()
        for folder in ('Backend/src','Backend/prisma','Frontend/src','Frontend/tests','Frontend/e2e','docs','research_rl','contracts'):
            files.update(p for p in (ROOT/folder).rglob('*') if p.is_file() and HERE not in p.parents and '__pycache__' not in p.parts)
        for folder in ('Backend','Frontend'): files.update(p for p in (ROOT/folder).glob('*') if p.is_file())
        files.add(ROOT/'.gitignore')
        save('validation/protected-before.json',[dict(path=p.relative_to(ROOT).as_posix(),sha256=sha(p)) for p in sorted(files)])
    checked={}
    for folder in (V1,PA2):
        manifest=load(folder/'files-created.json')['files']
        for f in manifest:
            path=(ROOT/f['path']) if folder==V1 else (folder/f['path'])
            assert path.exists() and sha(path)==f['sha256'],str(path)
        checked[folder.name]=len(manifest)
    rows=[r for r in load(V1/'raw-runs.json') if r['delay'] in DELAYS]
    assert len(rows)==1080 and len({runkey(r) for r in rows})==1080
    assert rows==load(PA2/'selected-runs.json')
    index={runkey(r):r for r in rows}
    for c in CELLS:
        for seed in SEEDS:
            aa,bb=[index[c+(seed,p)] for p in (A,B)]; assert aa['fingerprint']==bb['fingerprint']
            for r in (aa,bb):
                assert (V1/'traces'/f'{ident(r)}-{r["policy"]}.json.gz').exists()
                assert (PA2/'decision-reconstructions'/f'{ident(r)}-{r["policy"]}.json.gz').exists()
    oldstats=load(PA2/'statistical-comparisons.json'); verified=0
    for old in oldstats:
        aa,bb=[[index[cell(old)+(s,p)]['metrics'][old['metric']] for s in SEEDS] for p in (A,B)]
        fresh=helper.compare(aa,bb,old['metric'] in ('throughputPerHour','utilizationPct'))
        for key in ('meanA','meanB','meanDelta','sdDelta','ci95Low','ci95High','pUnadjusted'): close(fresh[key],old[key])
        verified+=1
    for metric in helper.PRIMARY:
        family=[r for r in oldstats if r['metric']==metric]
        for r,q in zip(family,helper.holm([r['pUnadjusted'] for r in family])): close(q,r['pHolm'])
    save('validation/data-audit.json',dict(runs=1080,pairs=540,cells=18,seedsPerCell=30,manifestsVerified=checked,
        pa2StatisticalRowsVerified=verified,pa2AdjustedPValuesVerified=72,
        originalVerification={f.name:load(f/'validation-results.json' if f==PA2 else f/'independent-verification.json') for f in (V1,PA2)},
        eventOrder='Recorded array order preserved, including simultaneous events. Event timestamps milliseconds from first arrival; no time advance except reading next archived event.',
        candidateInformation='Original decisions selected/shadow only; exact count-based candidate reconstruction validated against both. PA-2 chosen/shadow candidate fields cross-checked.',
        newSimulationRuns=0))
    save('results/selected-run-keys.json',[dict(key=list(runkey(r)),fingerprint=r['fingerprint'],trace=str((V1/'traces'/f'{ident(r)}-{r["policy"]}.json.gz').relative_to(ROOT))) for r in rows])
    print('Audit passed: 1080 archived runs, 540 pairs, PA-1/PA-2 manifests and statistics verified',flush=True)
    return rows

def analyze_run(row):
    trace=load(V1/'traces'/f'{ident(row)}-{row["policy"]}.json.gz'); inp=load(V1/'inputs'/f'{ident(row)}.json.gz')
    old=load(PA2/'decision-reconstructions'/f'{ident(row)}-{row["policy"]}.json.gz')['decisions']
    assert trace['metrics']==row['metrics'] and trace['fingerprint']==inp['fingerprint']==row['fingerprint']
    sc=inp['scenario']; dag=paths_from_dag(sc['steps']); si={s['id']:i for i,s in enumerate(sc['steps'])}; pi={p['id']:i for i,p in enumerate(sc['patients'])}
    roomdefs=sc['rooms']; roomnames=[r['id'] for r in roomdefs]; ri={r:i for i,r in enumerate(roomnames)}
    siblings={i:next(j for j,r in enumerate(roomdefs) if r['serviceId']==roomdefs[i]['serviceId'] and j!=i) for i in range(10)}
    # Membership sets independently track all three mutually exclusive active assignment states.
    members=[[set(),set(),set()] for _ in roomdefs]; statuses={}; active={}; rec={}; arrivals={}; completions={}; counts={r:[0,0,0] for r in roomnames}
    intervals=[]; decisions=[]; previous=0; dc=0; active_checks=0; events=trace['events']
    for e in events:
        t,p,kind=e['t'],e['patient'],e['type']; assert t>=previous
        if t>previous: intervals.append([previous,t,[[len(s) for s in room] for room in members]])
        previous=t
        if kind=='VISIT_ARRIVAL': assert p not in arrivals; arrivals[p]=t
        if 'step' not in e:
            if kind=='VISIT_COMPLETE':
                assert p not in active and all(statuses[(p,s)]=='COMPLETED' for s in si); completions[p]=t
            continue
        s=e['step']; key=(p,s); record=rec.setdefault(key,{})
        if kind=='READY':
            assert key not in statuses
            deps=sc['steps'][si[s]]['dependencies']; assert all(statuses[(p,d)]=='COMPLETED' for d in deps)
            expected=max((rec[(p,d)]['end'] for d in deps),default=arrivals[p]); assert t==expected
            statuses[key]='READY'; record['ready']=t
        elif kind=='ASSIGNED':
            assert p not in active and statuses[key]=='READY'
            eligible=[s['id'] for s in sc['steps'] if statuses.get((p,s['id']))=='READY']
            for i,r in enumerate(roomnames): counts[r]=[len(x) for x in members[i]]
            cc=helper.candidates(eligible,roomdefs,counts,si,pi[p]); ca,cb=helper.select(cc,A),helper.select(cc,B)
            chosen,shadow=(ca,cb) if row['policy']==A else (cb,ca); archived=trace['decisions'][dc]; prior=old[dc]; dc+=1
            assert (archived['t'],archived['patient'],archived['step'],archived['room'])==(t,p,chosen['step'],chosen['room'])
            assert (archived['alternateStep'],archived['alternateRoom'])==(shadow['step'],shadow['room'])
            assert prior['chosen']==chosen and prior['shadow']==shadow and prior['eligibleReadySteps']==eligible
            roots=sorted({path[0] for path in dag['paths'] if any(x in path for x in eligible)})
            decisions.append(dict(tMs=t,patient=p,selectedStep=s,selectedService=s,selectedRoom=e['room'],readySteps=eligible,
                validCandidateCount=len(cc),readyAlternativeCount=len(eligible),representedRootLineageCount=len(roots),rootLineages=roots,
                mergeReady=any(x in dag['mergeSteps'] for x in eligible),selectedOnDependencyPath=any(s in path and len(path)>1 for path in dag['paths']),
                selectedOnStructuralExpectedCriticalPath=any(s in path for path in dag['structuralCriticalPaths']),
                stepDisagreement=ca['step']!=cb['step'],roomDisagreement=ca['room']!=cb['room'],jointDisagreement=(ca['step'],ca['room'])!=(cb['step'],cb['room']),
                roomOnlyDisagreement=ca['step']==cb['step'] and ca['room']!=cb['room'],chosen=chosen,shadow=shadow))
            statuses[key]='WAITING'; active[p]=key; record.update(assigned=t,room=e['room']); members[ri[e['room']]][0].add(key)
        elif kind=='QR_ISSUED': assert statuses[key]=='WAITING'; record['qrIssued']=t
        elif kind=='PHYSICAL_ARRIVAL': assert 'qrIssued' in record; record['arrivalAtRoom']=t
        elif kind=='QR_CONSUMED': assert record['arrivalAtRoom']==t; record['qrConsumed']=t
        elif kind=='CHECKED_IN':
            assert statuses[key]=='WAITING' and record['qrConsumed']==t
            m=members[ri[e['room']]]; before=sum(map(len,m)); m[0].remove(key);m[1].add(key);assert sum(map(len,m))==before
            statuses[key]='CHECKED_IN';record['checked']=t
        elif kind=='QUEUE_ENTER': assert statuses[key]=='CHECKED_IN' and record['checked']==t;record['queue']=t
        elif kind=='SERVICE_START':
            m=members[ri[e['room']]]; assert statuses[key]=='CHECKED_IN' and not m[2] and record['queue']<=t
            m[1].remove(key);m[2].add(key);statuses[key]='IN_PROGRESS';record['start']=t
        elif kind=='SERVICE_COMPLETE':
            m=members[ri[e['room']]]; assert statuses[key]=='IN_PROGRESS' and active.pop(p)==key
            m[2].remove(key);statuses[key]='COMPLETED';record['end']=t
            assert t-record['start']==sc['patients'][pi[p]]['serviceDurationsMs'][s]
            assert record['checked']-record['assigned']==inp['delaysMs'][f'{p}/{s}']
        if kind in ('ASSIGNED','CHECKED_IN','SERVICE_START','SERVICE_COMPLETE'):
            all_members=[key for room in members for group in room for key in group]
            assert len(all_members)==len(set(all_members))==len(active)
            assert {k[0] for k in all_members}==set(active);active_checks+=1
    assert len(completions)==100 and dc==500 and len(rec)==500 and not active and all(not s for room in members for s in room)
    window=max(completions.values())-min(arrivals.values()); assert min(arrivals.values())==0; close(window,row['windowMs'])
    for saved in trace['records']:
        for f in ('ready','assigned','checked','start','end','room'): assert saved[f]==rec[(saved['patient'],saved['step'])][f]
    for d in decisions:
        r=rec[(d['patient'],d['selectedStep'])]
        d.update(recordedCheckinMs=r['checked'],recordedQueueEntryMs=r['queue'],recordedServiceStartMs=r['start'],recordedCompletionMs=r['end'])
    roomrows=[]; idle_rows=[]; pre_gap=q_gap=active_gap=workload_area=0
    for left,right,states in intervals:
        dt=right-left
        pre_gap+=st.mean(abs(states[i][0]-states[siblings[i]][0]) for i in range(0,10,2))*dt
        q_gap+=st.mean(abs(states[i][1]-states[siblings[i]][1]) for i in range(0,10,2))*dt
        active_gap+=st.mean(abs(sum(states[i])-sum(states[siblings[i]])) for i in range(0,10,2))*dt
        loads=[sum(v)*roomdefs[i]['expectedAverageProcessTimeSeconds'] for i,v in enumerate(states)]
        avg=sum(loads)/10;workload_area+=math.sqrt(sum((x-avg)**2 for x in loads)/10)*dt
    for i,room in enumerate(roomnames):
        integrals=[sum((end-start)*v[i][k] for start,end,v in intervals) for k in range(3)]
        maxpre=max(v[i][0] for _,_,v in intervals); peak=max(v[i][1] for _,_,v in intervals)
        peakduration=sum(end-start for start,end,v in intervals if v[i][1]==peak)/1000 if peak>0 else 0
        idle_pre=sum(end-start for start,end,v in intervals if v[i][2]==0 and v[i][0]>0)
        idle_none=sum(end-start for start,end,v in intervals if v[i][2]==0 and v[i][0]==0)
        idle_sibling=sum(end-start for start,end,v in intervals if v[i][2]==0 and v[siblings[i]][1]>0)
        feasible=sum(end-start for start,end,v in intervals if v[i][2]==0 and v[i][1]>0)
        rr=sorted([dict(patient=p,step=s,**r) for (p,s),r in rec.items() if r['room']==room],key=lambda r:r['start'])
        checkins=sorted(r['checked'] for r in rr);starts=sorted(r['start'] for r in rr)
        boundaries=[];end=0
        for r in rr:
            assert r['start']>=end
            if r['start']>end: boundaries.append((end,r['start']))
            end=r['end']
        if end<window:boundaries.append((end,window))
        for start,end in boundaries:
            next_c=bisect.bisect_left(checkins,start);next_s=bisect.bisect_left(starts,start)
            idle_rows.append(dict(room=room,service=roomdefs[i]['serviceId'],startMs=start,endMs=end,durationSeconds=(end-start)/1000,
                kind='startup' if start==0 else 'drain' if end==window else 'internal',
                nextRecordedCheckinMs=checkins[next_c] if next_c<len(checkins) else None,nextRecordedServiceStartMs=starts[next_s] if next_s<len(starts) else None,
                endIsWindowBoundary=end==window))
        durations=[(b-a)/1000 for a,b in boundaries]
        busy=sum(r['end']-r['start'] for r in rr);close(busy,integrals[2]);close(idle_pre+idle_none,window-busy)
        close(sum(durations)*1000,window-busy)
        roomrows.append(dict(room=room,service=roomdefs[i]['serviceId'],assignedCount=len(rr),assignmentShare=len(rr)/100,
            meanPrearrival=integrals[0]/window,maxPrearrival=maxpre,meanPhysicalQueue=integrals[1]/window,maxPhysicalQueue=peak,
            queuePeakDurationSeconds=peakduration,meanActiveCommitments=sum(integrals)/window,meanPhysicalOccupancy=(integrals[1]+integrals[2])/window,
            busySeconds=busy/1000,idleSeconds=(window-busy)/1000,idleWithCommitmentsSeconds=idle_pre/1000,idleWithoutCommitmentsSeconds=idle_none/1000,
            idleWhileSiblingQueuedSeconds=idle_sibling/1000,feasibleOwnQueueIdleSeconds=feasible/1000,
            longestIdleSeconds=max(durations,default=0),idleIntervalCount=len(durations),idleP50Seconds=percentile(durations,.5) if durations else 0,
            idleP95Seconds=percentile(durations,.95) if durations else 0,startupIdleSeconds=rr[0]['start']/1000,drainIdleSeconds=(window-rr[-1]['end'])/1000))
    assert all(r['feasibleOwnQueueIdleSeconds']==0 for r in roomrows),'Positive-duration idle room with its own checked-in queue'
    patientrows=[];service_rows=[];completion_times=sorted(completions.values());order_counts=Counter()
    for p in arrivals:
        records=sorted([dict(step=s,**r) for (pat,s),r in rec.items() if pat==p],key=lambda r:r['assigned'])
        order=[r['step'] for r in records];order_counts['>'.join(order)]+=1
        # Assignment through completion intervals cannot overlap for this visit.
        assert all(records[i]['assigned']>=records[i-1]['end'] for i in range(1,5))
        before=records[0]['assigned']-arrivals[p];gaps=sum(records[i]['assigned']-records[i-1]['end'] for i in range(1,5))
        travel=sum(r['checked']-r['assigned'] for r in records);queue=sum(r['start']-r['queue'] for r in records);busy=sum(r['end']-r['start'] for r in records)
        los=completions[p]-arrivals[p];assert before+gaps+travel+queue+busy==los
        for path in dag['paths']:
            for parent,child in zip(path,path[1:]): assert rec[(p,child)]['ready']>=rec[(p,parent)]['end']
        observed_service=[sum(rec[(p,s)]['end']-rec[(p,s)]['start'] for s in path)/1000 for path in dag['paths']]
        observed_residence=[sum(rec[(p,s)]['end']-rec[(p,s)]['ready'] for s in path)/1000 for path in dag['paths']]
        terminals={}
        for sink in dag['sinks']:
            r=rec[(p,sink)]; deps=sc['steps'][si[sink]]['dependencies']
            terminals[sink]=dict(readyAfterArrivalSeconds=(r['ready']-arrivals[p])/1000,readyToStartSeconds=(r['start']-r['ready'])/1000,
                physicalWaitSeconds=(r['start']-r['checked'])/1000,startToVisitCompletionSeconds=(completions[p]-r['start'])/1000,
                lastUnlockingParents=[d for d in deps if rec[(p,d)]['end']==r['ready']],parentCompletionSpreadSeconds=(max(rec[(p,d)]['end'] for d in deps)-min(rec[(p,d)]['end'] for d in deps))/1000 if deps else 0)
        patientrows.append(dict(patient=p,arrivalMs=arrivals[p],completionMs=completions[p],losSeconds=los/1000,executionOrder=order,
            arrivalToFirstServiceSeconds=(records[0]['start']-arrivals[p])/1000,prearrivalSeconds=travel/1000,physicalWaitSeconds=queue/1000,serviceSeconds=busy/1000,
            arrivalToFirstAssignmentSeconds=before/1000,betweenServiceAndNextAssignmentSeconds=gaps/1000,
            structuralCriticalExpectedSeconds=dag['structuralCriticalExpectedSeconds'],observedLongestServiceChainSeconds=max(observed_service),
            observedLongestResidenceChainSeconds=max(observed_residence),observedPathServiceSeconds=observed_service,observedPathResidenceSeconds=observed_residence,
            terminals=terminals,records=records))
    if row['workflow']=='SEQUENTIAL':
        assert len(order_counts)==1 and next(iter(order_counts)).split('>')==dag['paths'][0]
        assert not any(d['stepDisagreement'] or d['readyAlternativeCount']!=1 for d in decisions)
    for s in si:
        rr=[(p,r) for (p,step),r in rec.items() if step==s]
        sr=dict(service=s,meanReadyAfterArrivalSeconds=st.mean((r['ready']-arrivals[p])/1000 for p,r in rr),
            meanAssignedAfterArrivalSeconds=st.mean((r['assigned']-arrivals[p])/1000 for p,r in rr),meanStartAfterArrivalSeconds=st.mean((r['start']-arrivals[p])/1000 for p,r in rr),
            meanPhysicalWaitSeconds=st.mean((r['start']-r['checked'])/1000 for p,r in rr),meanReadyToAssignmentSeconds=st.mean((r['assigned']-r['ready'])/1000 for p,r in rr),
            firstStartSeconds=min(r['start'] for p,r in rr)/1000,lastCompletionSeconds=max(r['end'] for p,r in rr)/1000,
            meanOrdinal=st.mean(x['executionOrder'].index(s)+1 for x in patientrows))
        for field in ('ready','assigned','checked','start','end'):
            for q in (10,50,90,95,99):sr[f'{field}P{q}Seconds']=percentile([r[field]/1000 for p,r in rr],q/100)
        service_rows.append(sr)
    result={k:row[k] for k in ('workflow','processingProfile','delay','seed','policy')}
    result.update(meanPrearrivalPerRoom=st.mean(r['meanPrearrival'] for r in roomrows),maxPrearrivalSingleRoom=max(r['maxPrearrival'] for r in roomrows),
        commitmentImbalance=pre_gap/window,physicalQueueImbalance=q_gap/window,activeCommitmentImbalance=active_gap/window,workloadImbalanceSeconds=workload_area/window,
        assignmentCountGap=st.mean(abs(roomrows[i]['assignedCount']-roomrows[siblings[i]]['assignedCount']) for i in range(0,10,2)),
        maxPhysicalQueueSingleRoom=max(r['maxPhysicalQueue'] for r in roomrows),meanPhysicalQueuePerRoom=st.mean(r['meanPhysicalQueue'] for r in roomrows),
        meanQueuePeakDurationSeconds=st.mean(r['queuePeakDurationSeconds'] for r in roomrows),
        totalIdleRoomSeconds=sum(r['idleSeconds'] for r in roomrows),idleWithCommitmentsRoomSeconds=sum(r['idleWithCommitmentsSeconds'] for r in roomrows),
        idleWithoutCommitmentsRoomSeconds=sum(r['idleWithoutCommitmentsSeconds'] for r in roomrows),idleWhileSiblingQueuedRoomSeconds=sum(r['idleWhileSiblingQueuedSeconds'] for r in roomrows),
        feasibleOwnQueueIdleRoomSeconds=sum(r['feasibleOwnQueueIdleSeconds'] for r in roomrows),longestIdleSeconds=max(r['longestIdleSeconds'] for r in roomrows),
        startupIdleRoomSeconds=sum(r['startupIdleSeconds'] for r in roomrows),drainIdleRoomSeconds=sum(r['drainIdleSeconds'] for r in roomrows),
        stepDisagreementRate=st.mean(d['stepDisagreement'] for d in decisions),roomDisagreementRate=st.mean(d['roomDisagreement'] for d in decisions),
        jointDisagreementRate=st.mean(d['jointDisagreement'] for d in decisions),roomOnlyDisagreementRate=st.mean(d['roomOnlyDisagreement'] for d in decisions),
        meanReadyAlternativeCount=st.mean(d['readyAlternativeCount'] for d in decisions),meanCandidateCount=st.mean(d['validCandidateCount'] for d in decisions),
        meanRepresentedRootLineages=st.mean(d['representedRootLineageCount'] for d in decisions),mergeReadyDecisionRate=st.mean(d['mergeReady'] for d in decisions),
        selectedDependencyPathRate=st.mean(d['selectedOnDependencyPath'] for d in decisions),distinctExecutionOrders=len(order_counts),
        meanArrivalToFirstServiceSeconds=st.mean(p['arrivalToFirstServiceSeconds'] for p in patientrows),
        meanInterServiceAssignmentGapSeconds=st.mean(p['betweenServiceAndNextAssignmentSeconds'] for p in patientrows),
        observedLongestServiceChainSeconds=st.mean(p['observedLongestServiceChainSeconds'] for p in patientrows),
        observedLongestResidenceChainSeconds=st.mean(p['observedLongestResidenceChainSeconds'] for p in patientrows),
        makespanSeconds=window/1000,completionP50Seconds=percentile(completion_times,.5)/1000,completionP90Seconds=percentile(completion_times,.9)/1000,
        completionP95Seconds=percentile(completion_times,.95)/1000,completionP99Seconds=percentile(completion_times,.99)/1000,
        losMeanSeconds=st.mean(p['losSeconds'] for p in patientrows),losP95Seconds=percentile([p['losSeconds'] for p in patientrows],.95),
        slowServiceFirstStartSeconds=next(r['firstStartSeconds'] for r in service_rows if r['service']=='SERVICE_D'),
        slowServiceLastCompletionSeconds=next(r['lastCompletionSeconds'] for r in service_rows if r['service']=='SERVICE_D'))
    # Only a unique structural sink supports a single terminal-service decomposition.
    if len(dag['sinks'])==1:
        sink=dag['sinks'][0]; sr=next(r for r in service_rows if r['service']==sink)
        result.update(terminalReadyAfterArrivalSeconds=sr['meanReadyAfterArrivalSeconds'],terminalFirstStartSeconds=sr['firstStartSeconds'],
            terminalPhysicalWaitSeconds=sr['meanPhysicalWaitSeconds'],terminalReadyToStartSeconds=st.mean(p['terminals'][sink]['readyToStartSeconds'] for p in patientrows),
            terminalStartToVisitCompletionSeconds=st.mean(p['terminals'][sink]['startToVisitCompletionSeconds'] for p in patientrows))
    else:
        for k in ('terminalReadyAfterArrivalSeconds','terminalFirstStartSeconds','terminalPhysicalWaitSeconds','terminalReadyToStartSeconds','terminalStartToVisitCompletionSeconds'): result[k]=None
    close(result['losMeanSeconds'],row['metrics']['losSeconds']);close(result['workloadImbalanceSeconds'],row['metrics']['workloadImbalanceSeconds'])
    close(result['meanPhysicalQueuePerRoom']*10,row['metrics']['meanPhysicalQueueLength']);close(result['meanPrearrivalPerRoom']*10,row['metrics']['meanPrearrivalCount'])
    close(result['jointDisagreementRate'],row['metrics']['sameStatePairDisagreementRate'])
    close(st.mean(p['physicalWaitSeconds'] for p in patientrows)/5,row['metrics']['physicalWaitSeconds'])
    close(100*3600/result['makespanSeconds'],row['metrics']['throughputPerHour'])
    fname=f'{ident(row)}-{row["policy"]}.json.gz'
    save('timelines/room-states/'+fname,dict(runKey=list(runkey(row)),roomOrder=roomnames,stateColumns=['prearrival','checkedInQueue','inProgress'],intervalColumns=['startMs','endMs','states'],intervals=intervals))
    save('timelines/idle-intervals/'+fname,dict(runKey=list(runkey(row)),idleIntervals=idle_rows))
    save('timelines/patients/'+fname,dict(runKey=list(runkey(row)),dag=dag,patients=patientrows))
    save('results/decisions/'+fname,dict(runKey=list(runkey(row)),provenance='Exact recorded-state reconstruction; no events generated',decisions=decisions))
    return result,roomrows,service_rows,order_counts,dict(events=len(events),decisions=dc,activeChecks=active_checks),patientrows

def summarize(rows,metrics,rooms,services,orders,pairs):
    lookup={runkey(r):r for r in metrics}; original={runkey(r):r for r in rows}; summaries=[]; paired_rows=[]
    names=[k for k in metrics[0] if k not in ('workflow','processingProfile','delay','seed','policy')]
    for c in CELLS:
        for seed in SEEDS:
            aa,bb=[lookup[c+(seed,p)] for p in (A,B)]
            delta={k:bb[k]-aa[k] if aa[k] is not None and bb[k] is not None else None for k in names}
            outcomes={k:original[c+(seed,B)]['metrics'][k]-original[c+(seed,A)]['metrics'][k] for k in ('losSeconds','p95PhysicalWaitSeconds','physicalWaitSeconds','readyToServiceSeconds','throughputPerHour','utilizationPct')}
            close(outcomes['losSeconds'],5*outcomes['physicalWaitSeconds']);close(delta['totalIdleRoomSeconds'],10*delta['makespanSeconds'])
            paired_rows.append(dict(workflow=c[0],processingProfile=c[1],delay=c[2],seed=seed,delta=delta,outcomes=outcomes))
        for metric in names:
            aa,bb=[[lookup[c+(s,p)][metric] for s in SEEDS] for p in (A,B)]
            if any(x is None for x in aa+bb): continue
            dd=[b-a for a,b in zip(aa,bb)]
            los=[x['outcomes']['losSeconds'] for x in paired_rows if cell(x)==c]; p95=[x['outcomes']['p95PhysicalWaitSeconds'] for x in paired_rows if cell(x)==c]
            summaries.append(dict(workflow=c[0],processingProfile=c[1],delay=c[2],metric=metric,**paired(aa,bb),
                pearsonPairedDeltaWithLos=correlation(dd,los),pearsonPairedDeltaWithP95=correlation(dd,p95)))
    save('results/per-scenario-metrics.json',summaries);csvsave('results/per-scenario-metrics.csv',summaries)
    save('results/per-seed-paired-differences.json',paired_rows)
    groups={'commitment-concentration':['meanPrearrival','maxPrearrival','commitmentImbalance','physicalQueue','assignment','Queue','activeCommitment','workload'],
        'step-order-divergence':['Disagreement','Alternative','Candidate','Root','Dependency','distinctExecution','mergeReady'],
        'dag-timing':['terminal','ArrivalToFirst','InterService','LongestServiceChain','LongestResidenceChain'],
        'idle-capacity':['Idle','idle'], 'tail-completion':['makespan','completionP','losP','slowService']}
    for name,prefixes in groups.items():save(f'results/{name}.json',[r for r in summaries if any(p in r['metric'] for p in prefixes)])
    save('results/run-metrics.json',metrics);save('results/room-metrics.json',rooms);save('results/service-timing.json',services);save('results/execution-orders.json',orders);save('results/cross-trajectory-comparisons.json',pairs)
    return summaries,paired_rows

def run():
    rows=audit();metrics=[];room_results=[];service_results=[];order_results=[];cross=[];counts=Counter();dags={}
    previous=None
    for i,row in enumerate(rows):
        result,rooms,services,orders,checks,patients=analyze_run(row);metrics.append(result);counts.update(checks)
        meta={k:row[k] for k in ('workflow','processingProfile','delay','seed','policy')}
        room_results.extend(dict(**meta,**r) for r in rooms);service_results.extend(dict(**meta,**r) for r in services);order_results.append(dict(**meta,counts=orders))
        if row['policy']==A: previous={p['patient']:p for p in patients}
        else:
            assert previous is not None
            ordinal=sum(sum(x!=y for x,y in zip(previous[p['patient']]['executionOrder'],p['executionOrder'])) for p in patients)
            room_diff=sum({r['step']:r['room'] for r in previous[p['patient']]['records']}[r['step']]!=r['room'] for p in patients for r in p['records'])
            changed=sum(previous[p['patient']]['executionOrder']!=p['executionOrder'] for p in patients)
            if row['workflow']=='SEQUENTIAL':assert ordinal==changed==0
            cross.append(dict(workflow=row['workflow'],processingProfile=row['processingProfile'],delay=row['delay'],seed=row['seed'],ordinalStepDisagreementRate=ordinal/500,matchedServiceRoomDisagreementRate=room_diff/500,patientsWithDifferentOrder=changed))
        if (i+1)%120==0:print(f'Read and reconstructed {i+1}/1080 archived runs',flush=True)
    assert len(metrics)==1080 and len(cross)==540
    summaries,paired_rows=summarize(rows,metrics,room_results,service_results,order_results,cross)
    save('validation/reconstruction-checks.json',dict(runs=1080,pairs=540,cells=18,seedsPerCell=30,**counts,
        sequentialOrderDivergences=0,positiveDurationOwnQueueIdleIntervals=0,newEventsGenerated=0,newSimulationRuns=0,newPoliciesImplemented=0,
        scope='S1-S3 only',stateTracking='Disjoint assignment membership sets, conservation at check-in, correct assignment removed on completion; terminal empty state verified'))
    print('Recorded-event reconstruction complete',flush=True)

def integrity():
    baseline=load(HERE/'validation/protected-before.json')
    changed=[r['path'] for r in baseline if not (ROOT/r['path']).exists() or sha(ROOT/r['path'])!=r['sha256']]
    assert not changed,changed
    save('validation/integrity-after.json',dict(protectedFiles=len(baseline),changedFiles=[],noChangesOutsidePa3=True,
        pa1VerificationSha256=sha(V1/'independent-verification.json'),pa2VerificationSha256=sha(PA2/'validation-results.json')))
    print(f'Integrity confirmed: {len(baseline)} original files unchanged',flush=True)

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('stage',choices=['audit','run','integrity']);args=p.parse_args()
    {'audit':audit,'run':run,'integrity':integrity}[args.stage]()

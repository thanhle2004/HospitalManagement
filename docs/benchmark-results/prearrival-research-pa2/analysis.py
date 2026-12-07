"""Read-only analysis of archived PA-Research data. No simulator imports or execution."""
import argparse
import csv
import gzip
import hashlib
import json
import math
import statistics as st
import sys
from collections import Counter, defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
SOURCE = HERE.parent / 'prearrival-research-v1'
A, B = 'SYSTEM_WITH_PREARRIVAL', 'SYSTEM_WITHOUT_PREARRIVAL'
WORKFLOWS = ('INDEPENDENT', 'SEQUENTIAL', 'PARTIAL')
PROFILES = ('HOMOGENEOUS', 'HETEROGENEOUS')
DELAYS = ('S1', 'S2', 'S3')
SEEDS = tuple(range(20261001, 20261031))
PRIMARY = ('physicalWaitSeconds', 'p95PhysicalWaitSeconds', 'losSeconds', 'readyToServiceSeconds')
SECONDARY = ('throughputPerHour', 'utilizationPct', 'sameStatePairDisagreementRate', 'workloadImbalanceSeconds')
CASES = {'case-a': ('SEQUENTIAL', 'HOMOGENEOUS', 'S3'), 'case-b': ('PARTIAL', 'HOMOGENEOUS', 'S3'), 'case-c': ('INDEPENDENT', 'HETEROGENEOUS', 'S3')}

def load(path):
    if str(path).endswith('.gz'):
        with gzip.open(path, 'rt', encoding='utf-8') as f: return json.load(f)
    return json.loads(Path(path).read_text(encoding='utf-8-sig'))

def save(name, value):
    path = HERE / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, indent=2, allow_nan=False) + '\n', encoding='utf-8')

def csvsave(name, rows):
    if not rows: return
    with (HERE / name).open('w', newline='', encoding='utf-8') as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0])); w.writeheader(); w.writerows(rows)

def sha(path): return hashlib.sha256(Path(path).read_bytes()).hexdigest()
def cell(r): return tuple(r[k] for k in ('workflow', 'processingProfile', 'delay'))
def runkey(r): return cell(r) + (r['seed'], r['policy'])
def ident(r): return '-'.join(str(r[k]) for k in ('workflow', 'processingProfile', 'delay', 'seed'))
def close(a, b, tol=1e-7):
    assert math.isclose(a, b, rel_tol=1e-10, abs_tol=tol), (a, b)
def percentile(values, q):
    v = sorted(values); return v[max(0, math.ceil(q * len(v)) - 1)]

def beta_cf(a, b, x):
    tiny = 1e-300; qab=a+b; qap=a+1; qam=a-1
    c=1.; d=1-qab*x/qap; d=1/(d if abs(d)>tiny else tiny); h=d
    for m in range(1, 501):
        aa=m*(b-m)*x/((qam+2*m)*(a+2*m))
        d=1+aa*d; d=d if abs(d)>tiny else tiny
        c=1+aa/c; c=c if abs(c)>tiny else tiny
        d=1/d; h*=d*c
        aa=-(a+m)*(qab+m)*x/((a+2*m)*(qap+2*m))
        d=1+aa*d; d=d if abs(d)>tiny else tiny
        c=1+aa/c; c=c if abs(c)>tiny else tiny
        d=1/d; delta=d*c; h*=delta
        if abs(delta-1)<3e-14: return h
    raise ArithmeticError('Incomplete beta did not converge')

def beta_regularized(x, a, b):
    if x<=0: return 0.
    if x>=1: return 1.
    bt=math.exp(math.lgamma(a+b)-math.lgamma(a)-math.lgamma(b)+a*math.log(x)+b*math.log1p(-x))
    if x<(a+1)/(a+b+2): return bt*beta_cf(a,b,x)/a
    return 1-bt*beta_cf(b,a,1-x)/b

def student_p(t, df=29):
    return beta_regularized(df/(df+t*t), df/2, .5)

def student_critical(df=29):
    lo,hi=0.,20.
    for _ in range(70):
        mid=(lo+hi)/2
        if student_p(mid,df)>.05: lo=mid
        else: hi=mid
    return (lo+hi)/2

def holm(ps):
    adjusted=[0.]*len(ps); prior=0.
    for rank,i in enumerate(sorted(range(len(ps)),key=lambda i:(ps[i],i))):
        prior=max(prior,(len(ps)-rank)*ps[i]); adjusted[i]=min(1.,prior)
    return adjusted

def compare(aa,bb,higher=False):
    dd=[b-a for a,b in zip(aa,bb)]; n=len(dd); sd=st.stdev(dd); delta=st.mean(dd)
    se=sd/math.sqrt(n); half=student_critical(n-1)*se
    t=delta/se if se else None
    p=student_p(t,n-1) if se else (1. if delta==0 else 0.)
    return dict(n=n,meanA=st.mean(aa),meanB=st.mean(bb),sdA=st.stdev(aa),sdB=st.stdev(bb),meanDelta=delta,
                percentageDifference=100*delta/st.mean(aa) if st.mean(aa) else None,sdDelta=sd,
                ci95Low=delta-half,ci95High=delta+half,tStatistic=t,pUnadjusted=p,
                bWins=sum(x>1e-9 if higher else x< -1e-9 for x in dd),ties=sum(abs(x)<=1e-9 for x in dd),
                aWins=sum(x< -1e-9 if higher else x>1e-9 for x in dd))

def protected_files():
    paths=set()
    for folder in ('Backend/src','Backend/prisma','Frontend/src','Frontend/tests','Frontend/e2e','docs','research_rl','contracts'):
        for p in (ROOT/folder).rglob('*'):
            if p.is_file() and HERE not in p.parents and '__pycache__' not in p.parts: paths.add(p)
    for folder in ('Backend','Frontend'):
        paths.update(p for p in (ROOT/folder).glob('*') if p.is_file())
    paths.add(ROOT/'.gitignore')
    return sorted(paths)

def audit():
    baseline=HERE/'protected-before.json'
    if not baseline.exists(): save('protected-before.json',[{'path':p.relative_to(ROOT).as_posix(),'sha256':sha(p)} for p in protected_files()])
    rows=load(SOURCE/'raw-runs.json'); selected=[r for r in rows if r['delay'] in DELAYS]
    assert len(selected)==1080
    index={runkey(r):r for r in selected}; assert len(index)==1080
    source_files=load(SOURCE/'files-created.json')['files']
    mismatches=[]
    for item in source_files:
        p=ROOT/item['path']
        if not p.exists() or sha(p)!=item['sha256']: mismatches.append(item['path'])
    assert not mismatches, mismatches
    for w in WORKFLOWS:
        for p in PROFILES:
            for d in DELAYS:
                for seed in SEEDS:
                    pair=[index[(w,p,d,seed,policy)] for policy in (A,B)]
                    assert pair[0]['fingerprint']==pair[1]['fingerprint']
                    for r in pair:
                        assert (SOURCE/'traces'/f'{ident(r)}-{r["policy"]}.json.gz').exists()
                        assert r['metrics']['completedVisits']==100 and r['patientCount']==100
                    assert (SOURCE/'inputs'/f'{ident(pair[0])}.json.gz').exists()
    result={'selectedRuns':1080,'pairedComparisons':540,'cells':18,'pairedSeedsPerCell':30,'missingArtifacts':[],
            'originalManifestFilesVerified':len(source_files),'originalIndependentVerification':load(SOURCE/'independent-verification.json'),
            'sourceDirectory':str(SOURCE),'implementationDirectory':str(ROOT/'Backend/src/modules/simulation/prearrival-research'),
            'discoveredArtifactNames':sorted(p.name for p in SOURCE.iterdir()),
            'traceLimitation':'Candidate ETA snapshots were not recorded. Counts and ETA can be deterministically reconstructed from ordered existing events and checked against recorded selected and alternate choices.',
            'noSimulationExecution':True}
    save('data-audit.json',result); save('selected-runs.json',selected)
    print('Audited 1080 existing runs / 540 pairs; original manifest intact',flush=True)
    return selected

def statistical_analysis(rows):
    index={runkey(r):r for r in rows}; original=load(SOURCE/'aggregated-results.json')
    original_pairs={(cell(r)+(r['seed'],)):r for r in load(SOURCE/'paired-differences.json') if r['delay'] in DELAYS}
    results=[]; pairs=[]
    for w in WORKFLOWS:
        for p in PROFILES:
            for d in DELAYS:
                rr=[[index[(w,p,d,s,policy)] for policy in (A,B)] for s in SEEDS]
                for a,b in rr:
                    delta={m:b['metrics'][m]-a['metrics'][m] for m in a['metrics']}
                    for m,v in delta.items(): close(v,original_pairs[(w,p,d,a['seed'])]['delta'][m])
                    close(delta['losSeconds'],5*delta['physicalWaitSeconds'])
                    pairs.append(dict(workflow=w,processingProfile=p,delay=d,seed=a['seed'],delta=delta))
                for metric in PRIMARY+SECONDARY:
                    stats=compare([r[0]['metrics'][metric] for r in rr],[r[1]['metrics'][metric] for r in rr],metric in ('throughputPerHour','utilizationPct'))
                    old=next(x for x in original if cell(x)==(w,p,d) and x['metric']==metric)
                    for name in ('meanA','meanB','sdA','sdB','meanDelta','sdDelta','ci95Low','ci95High','n','aWins','bWins','ties'): close(stats[name],old[name])
                    results.append(dict(workflow=w,processingProfile=p,delay=d,metric=metric,**stats))
    for metric in PRIMARY:
        family=[r for r in results if r['metric']==metric]; assert len(family)==18
        for r,q in zip(family,holm([r['pUnadjusted'] for r in family])):
            r.update(pHolm=q,holmFamily=f'{metric}:18 cells',supportedHolm=q<.05)
    save('statistical-comparisons.json',results); csvsave('primary-comparisons.csv',[r for r in results if r['metric'] in PRIMARY]); save('paired-differences.json',pairs)
    save('adjusted-p-values.json',[{k:r[k] for k in ('workflow','processingProfile','delay','metric','pUnadjusted','pHolm','holmFamily','supportedHolm')} for r in results if r['metric'] in PRIMARY])
    selections=[]
    for name,c in CASES.items():
        dd=[p for p in pairs if cell(p)==c]; median=st.median(x['delta']['losSeconds'] for x in dd)
        pick=min(dd,key=lambda x:(abs(x['delta']['losSeconds']-median),x['seed']))
        selections.append(dict(case=name,workflow=c[0],processingProfile=c[1],delay=c[2],seed=pick['seed'],medianDeltaLosSeconds=median,
                               selectedDeltaLosSeconds=pick['delta']['losSeconds'],distanceFromMedianSeconds=abs(pick['delta']['losSeconds']-median),
                               rule='Minimize absolute distance to median paired LOS difference; ties choose smallest seed.'))
    save('representative-seeds.json',selections)
    return results,selections

def candidates(eligible, roomdefs, counts, step_indices, patient_index):
    cc=[]
    for step in eligible:
        si=step_indices[step]
        for ri,r in enumerate(roomdefs):
            if r['serviceId']!=step: continue
            pre,q,busy=counts[r['id']]; expected=r['expectedAverageProcessTimeSeconds']
            cc.append(dict(step=step,room=r['id'],prearrival=pre,checkedIn=q,inProgress=busy,expectedSeconds=expected,
                           etaA=(pre+q+busy)*expected,etaB=(q+busy)*expected,
                           tie=[si+1,r['sortOrder'],patient_index*5+si+1,ri+1]))
    assert cc
    return cc

def select(cc,policy): return min(cc,key=lambda c:(c['etaA' if policy==A else 'etaB'],*c['tie']))

def reconstruct(row, representative=False):
    trace=load(SOURCE/'traces'/f'{ident(row)}-{row["policy"]}.json.gz')
    inp=load(SOURCE/'inputs'/f'{ident(row)}.json.gz'); sc=inp['scenario']
    assert trace['metrics']==row['metrics'] and trace['fingerprint']==row['fingerprint']==inp['fingerprint']
    for f in ('seed','workflow','processingProfile'): assert trace[f]==row[f]==sc[f]
    assert trace['delay']==row['delay']==inp['delay'] and trace['policy']==row['policy']
    material={k:inp[k] for k in ('scenario','delay','delaysMs')}
    assert hashlib.sha256(json.dumps(material,separators=(',',':')).encode()).hexdigest()==inp['fingerprint']
    pi={p['id']:i for i,p in enumerate(sc['patients'])}; si={s['id']:i for i,s in enumerate(sc['steps'])}
    deps={s['id']:s['dependencies'] for s in sc['steps']}; counts={r['id']:[0,0,0] for r in sc['rooms']}
    statuses={}; active={}; arrivals={}; completions={}; rec={}; decision_rows=[]; metrics=Counter()
    roomsegments=[]; hospital=[]; last=0; decision_index=0; max_pre=max_q=0
    for e in trace['events']:
        t,p,kind=e['t'],e['patient'],e['type']; assert t>=last; dt=t-last
        if dt:
            pre=sum(x[0] for x in counts.values()); q=sum(x[1] for x in counts.values()); busy=sum(x[2] for x in counts.values())
            metrics['prePersonMs']+=pre*dt; metrics['queuePersonMs']+=q*dt
            metrics['idleRoomMs']+=(10-busy)*dt
            metrics['idleWithPrearrivalRoomMs']+=sum(x[2]==0 and x[0]>0 for x in counts.values())*dt
            loads=[sum(counts[r['id']])*r['expectedAverageProcessTimeSeconds'] for r in sc['rooms']]
            metrics['workloadImbalanceIntegral']+=st.pstdev(loads)*dt
            metrics['preGapIntegral']+=st.mean(abs(counts[sc['rooms'][i]['id']][0]-counts[sc['rooms'][i+1]['id']][0]) for i in range(0,10,2))*dt
            if representative:
                hospital.append(dict(startMs=last,endMs=t,prearrival=pre,physicalQueue=q,inProgress=busy))
                for room,(pr,qu,bu) in counts.items():
                    roomsegments.append(dict(room=room,startMs=last,endMs=t,prearrival=pr,physicalQueue=qu,inProgress=bu))
        last=t
        if kind=='VISIT_ARRIVAL': arrivals[p]=t
        if 'step' not in e:
            if kind=='VISIT_COMPLETE': completions[p]=t
            continue
        s=e['step']; k=(p,s); r=rec.setdefault(k,{})
        if kind=='READY':
            assert all(statuses.get((p,d))=='COMPLETED' for d in deps[s]); statuses[k]='READY'; r['ready']=t
        elif kind=='ASSIGNED':
            assert p not in active and statuses[k]=='READY'
            eligible=[s['id'] for s in sc['steps'] if statuses.get((p,s['id']))=='READY']
            cc=candidates(eligible,sc['rooms'],counts,si,pi[p]); ca,cb=select(cc,A),select(cc,B)
            chosen=ca if row['policy']==A else cb; other=cb if row['policy']==A else ca
            recorded=trace['decisions'][decision_index]; decision_index+=1
            assert (recorded['t'],recorded['patient'],recorded['step'],recorded['room'])==(t,p,chosen['step'],chosen['room'])
            assert (recorded['alternateStep'],recorded['alternateRoom'])==(other['step'],other['room'])
            assert (s,e['room'])==(chosen['step'],chosen['room'])
            step_diff=ca['step']!=cb['step']; room_diff=ca['room']!=cb['room']
            metrics['sameStateStepDisagreements']+=step_diff
            metrics['sameStateRoomOnlyDisagreements']+=room_diff and not step_diff
            metrics['sameStateRoomDisagreements']+=room_diff
            metrics['selectedPreCountSum']+=chosen['prearrival']; metrics['selectedCheckedInSum']+=chosen['checkedIn']; metrics['selectedInProgressSum']+=chosen['inProgress']
            metrics['selectedEmptyCommitted']+=chosen['checkedIn']+chosen['inProgress']==0 and chosen['prearrival']>0
            metrics['avoidedIdleCommittedAlternative']+=(chosen['checkedIn']+chosen['inProgress']>0 and any(c['inProgress']==0 and c['checkedIn']==0 and c['prearrival']>0 and c['room']!=chosen['room'] for c in cc))
            sibling=[c for c in cc if c['step']==chosen['step'] and c['room']!=chosen['room']][0]
            metrics['selectedMorePreThanSibling']+=chosen['prearrival']>sibling['prearrival']
            dr=dict(tMs=t,patient=p,eligibleReadySteps=eligible,selectedStep=s,selectedRoom=e['room'],sameStateStepDisagreement=step_diff,
                    sameStateRoomOnlyDisagreement=room_diff and not step_diff,chosen=chosen,shadow=other)
            if representative: dr['candidates']=cc
            decision_rows.append(dr)
            active[p]=k; statuses[k]='WAITING'; r['assigned']=t; r['room']=e['room']; counts[e['room']][0]+=1
        elif kind=='QR_ISSUED': assert statuses[k]=='WAITING'; r['qrIssued']=t
        elif kind=='PHYSICAL_ARRIVAL': assert 'qrIssued' in r; r['physicalArrival']=t
        elif kind=='QR_CONSUMED': assert r['physicalArrival']==t; r['qrConsumed']=t
        elif kind=='CHECKED_IN':
            assert statuses[k]=='WAITING' and r['qrConsumed']==t; statuses[k]='CHECKED_IN'; r['checked']=t
            counts[e['room']][0]-=1; counts[e['room']][1]+=1
        elif kind=='QUEUE_ENTER': assert r['checked']==t; r['queue']=t
        elif kind=='SERVICE_START':
            assert statuses[k]=='CHECKED_IN' and counts[e['room']][2]==0; statuses[k]='IN_PROGRESS'; r['start']=t
            counts[e['room']][1]-=1; counts[e['room']][2]+=1
        elif kind=='SERVICE_COMPLETE':
            assert statuses[k]=='IN_PROGRESS' and active.pop(p)==k; statuses[k]='COMPLETED'; r['end']=t; counts[e['room']][2]-=1
            assert t-r['start']==sc['patients'][pi[p]]['serviceDurationsMs'][s]
            assert r['checked']-r['assigned']==inp['delaysMs'][f'{p}/{s}']
        max_pre=max(max_pre,max(x[0] for x in counts.values())); max_q=max(max_q,max(x[1] for x in counts.values()))
        assert all(min(c)>=0 and c[2]<=1 for c in counts.values())
    assert len(completions)==100 and len(rec)==500 and decision_index==500 and not active
    assert all(sum(x)==0 for x in counts.values())
    for record in trace['records']:
        r=rec[(record['patient'],record['step'])]
        for field in ('ready','assigned','checked','start','end','room'): assert r[field]==record[field]
    window=max(completions.values())-min(arrivals.values()); close(window,row['windowMs'])
    waits=[(r['start']-r['queue'])/1000 for r in rec.values()]
    los=[(completions[p]-arrivals[p])/1000 for p in arrivals]; busy=sum(r['end']-r['start'] for r in rec.values())
    delay=sum(r['checked']-r['assigned'] for r in rec.values())
    recomputed=dict(physicalWaitSeconds=st.mean(waits),p95PhysicalWaitSeconds=percentile(waits,.95),losSeconds=st.mean(los),
                    readyToServiceSeconds=st.mean((r['start']-r['ready'])/1000 for r in rec.values()),throughputPerHour=100*3600000/window,utilizationPct=busy/(10*window)*100,
                    meanPrearrivalCount=metrics['prePersonMs']/window,meanPhysicalQueueLength=metrics['queuePersonMs']/window,
                    workloadImbalanceSeconds=metrics['workloadImbalanceIntegral']/window,
                    sameStatePairDisagreementRate=metrics['sameStateRoomDisagreements']/500,sameStateRoomDisagreementRate=metrics['sameStateRoomDisagreements']/500)
    for metric,value in recomputed.items(): close(value,row['metrics'][metric])
    close(sum(los)*1000,sum(r['end']-r['assigned'] for r in rec.values()))
    close(metrics['prePersonMs'],delay); close(metrics['queuePersonMs'],sum(waits)*1000)
    room_rows=[]
    for room in sc['rooms']:
        rr=[r for r in rec.values() if r['room']==room['id']]; original=next(x for x in row['rooms'] if x['id']==room['id'])
        work=sum(r['end']-r['start'] for r in rr); assert len(rr)==original['assignments']; close(work,original['busyMs'])
        room_rows.append(dict(room=room['id'],assignments=len(rr),busySeconds=work/1000,idleSeconds=(window-work)/1000,
                              meanPhysicalWaitSeconds=st.mean((r['start']-r['checked'])/1000 for r in rr),lastCompletionSeconds=max(r['end'] for r in rr)/1000))
    summaries={}
    for service in si:
        rr=[(p,r) for (p,s),r in rec.items() if s==service]
        summaries[service]={f'{field}AfterArrivalSeconds':st.mean((r[field]-arrivals[p])/1000 for p,r in rr) for field in ('ready','assigned','start','end')}
        summaries[service].update(physicalWaitSeconds=st.mean((r['start']-r['checked'])/1000 for p,r in rr),readyToServiceSeconds=st.mean((r['start']-r['ready'])/1000 for p,r in rr))
    orders={p:[s for _,s in sorted((r['assigned'],s) for (pat,s),r in rec.items() if pat==p)] for p in arrivals}
    completion_seconds=sorted(t/1000 for t in completions.values())
    result={k:row[k] for k in ('workflow','processingProfile','delay','seed','policy')}
    result.update(decisions=500,sameStateStepDisagreementRate=metrics['sameStateStepDisagreements']/500,
                  sameStateRoomOnlyDisagreementRate=metrics['sameStateRoomOnlyDisagreements']/500,
                  sameStateRoomDisagreementRate=metrics['sameStateRoomDisagreements']/500,
                  selectedPrearrivalMean=metrics['selectedPreCountSum']/500,selectedCheckedInMean=metrics['selectedCheckedInSum']/500,selectedInProgressMean=metrics['selectedInProgressSum']/500,
                  selectedPhysicallyEmptyCommittedRate=metrics['selectedEmptyCommitted']/500,selectedMorePreThanSiblingRate=metrics['selectedMorePreThanSibling']/500,
                  avoidedIdleCommittedAlternativeRate=metrics['avoidedIdleCommittedAlternative']/500,
                  idleWithPrearrivalRoomSeconds=metrics['idleWithPrearrivalRoomMs']/1000,idleWithPrearrivalCapacityPct=100*metrics['idleWithPrearrivalRoomMs']/(10*window),
                  idleRoomSeconds=metrics['idleRoomMs']/1000,prearrivalGapTimeMean=metrics['preGapIntegral']/window,
                  maxPrearrivalSingleRoom=max_pre,maxPhysicalQueueSingleRoom=max_q,
                  assignmentGap=st.mean(abs(room_rows[i]['assignments']-room_rows[i+1]['assignments']) for i in range(0,10,2)),
                  makespanSeconds=window/1000,completionP50Seconds=percentile(completion_seconds,.5),completionP95Seconds=percentile(completion_seconds,.95),
                  completionP99Seconds=percentile(completion_seconds,.99),tailAfter95Seconds=completion_seconds[-1]-percentile(completion_seconds,.95),
                  losP50Seconds=percentile(los,.5),losP95Seconds=percentile(los,.95),losMaxSeconds=max(los),waitMaxSeconds=max(waits),
                  totalServiceSeconds=busy/1000,totalTravelSeconds=delay/1000,
                  readyMeanAfterArrivalSeconds=st.mean((r['ready']-arrivals[p])/1000 for (p,s),r in rec.items()),
                  startMeanAfterArrivalSeconds=st.mean((r['start']-arrivals[p])/1000 for (p,s),r in rec.items()),
                  readyToAssignmentSeconds=st.mean((r['assigned']-r['ready'])/1000 for r in rec.values()),
                  firstStepCounts=dict(Counter(order[0] for order in orders.values())),stepOrderCounts=dict(Counter('>'.join(order) for order in orders.values())),
                  serviceSummaries=summaries,roomSummaries=room_rows)
    decision_path=HERE/'decision-reconstructions'/f'{ident(row)}-{row["policy"]}.json.gz'; decision_path.parent.mkdir(exist_ok=True)
    with decision_path.open('wb') as f:
        with gzip.GzipFile(filename='',mode='wb',fileobj=f,mtime=0) as g:
            g.write(json.dumps({'runKey':list(runkey(row)),'provenance':'Derived from archived event order; selected and shadow choices exactly verified against recorded decisions; no events generated.','decisions':decision_rows},separators=(',',':')).encode())
    detail={'records':[dict(patient=p,step=s,**r) for (p,s),r in rec.items()], 'arrivals':arrivals,'completions':completions,'orders':orders,
            'decisions':decision_rows,'hospitalIntervals':hospital,'roomIntervals':roomsegments,'losSeconds':los,'waitSeconds':waits,'completionSeconds':completion_seconds}
    return result,detail

def analyze():
    rows=audit(); stats,selections=statistical_analysis(rows)
    selected={(cell(s),s['seed']):s['case'] for s in selections}; derived=[]; trajectories=[]; representative={}; distributions={}
    bykey={runkey(r):r for r in rows}; oldbehavior={(cell(x)+(x['seed'],)):x for x in load(SOURCE/'policy-behavior.json')}
    checked=0
    for w in WORKFLOWS:
        for p in PROFILES:
            for d in DELAYS:
                for seed in SEEDS:
                    results=[]; details=[]; k=((w,p,d),seed); case=selected.get(k)
                    for policy in (A,B):
                        row=bykey[(w,p,d,seed,policy)]; result,detail=reconstruct(row,bool(case)); derived.append(result); results.append(result); details.append(detail); checked+=1
                        if (w,p,d) in CASES.values():
                            name=next(n for n,c in CASES.items() if c==(w,p,d))
                            dist=distributions.setdefault(name,{}).setdefault(policy,{'losSeconds':[],'waitSeconds':[],'completionSeconds':[]})
                            for measure in dist: dist[measure].extend(detail[measure])
                        if case: representative.setdefault(case,{})[policy]={'run':row,'summary':result,**detail}
                    aa,bb=details; a,b=results
                    close(a['totalServiceSeconds'],b['totalServiceSeconds']); close(a['totalTravelSeconds'],b['totalTravelSeconds'])
                    for r in (a,b): close(bykey[(w,p,d,seed,r['policy'])]['metrics']['utilizationPct']/bykey[(w,p,d,seed,r['policy'])]['metrics']['throughputPerHour'],r['totalServiceSeconds']/36000)
                    matched={ (r['patient'],r['step']):r for r in bb['records'] }
                    roomrate=sum(r['room']!=matched[(r['patient'],r['step'])]['room'] for r in aa['records'])/500
                    close(roomrate,oldbehavior[(w,p,d,seed)]['matchedPatientStepRoomDisagreementRate'])
                    orderrate=sum(x!=y for patient in aa['orders'] for x,y in zip(aa['orders'][patient],bb['orders'][patient]))/500
                    trajectories.append(dict(workflow=w,processingProfile=p,delay=d,seed=seed,matchedPatientStepRoomDisagreementRate=roomrate,
                        matchedPatientOrdinalStepDisagreementRate=orderrate,patientsWithDifferentOrder=sum(aa['orders'][pat]!=bb['orders'][pat] for pat in aa['orders']),
                        bCompletionsAfterAMakespan=sum(t>a['makespanSeconds']*1000 for t in bb['completions'].values()),
                        aCompletionsAfterBMakespan=sum(t>b['makespanSeconds']*1000 for t in aa['completions'].values())))
                    if checked%120==0: print(f'Reconstructed and verified {checked}/1080 archived runs',flush=True)
    save('derived-run-metrics.json',derived); save('trajectory-comparisons.json',trajectories)
    save('case-distributions.json',distributions)
    for name,data in representative.items():
        aa,bb=data[A],data[B]
        changed=sorted(p for p in aa['orders'] if aa['orders'][p]!=bb['orders'][p])
        divergence=next((x for x in aa['decisions'] if x['selectedRoom']!=x['shadow']['room']),aa['decisions'][0])
        patient=changed[0] if changed else divergence['patient']
        data['focusPatient']=patient; data['patientSelectionRule']='Lexicographically first patient with differing step order, else patient at first same-state selector divergence on A trajectory.'
        for policy in (A,B):
            data[policy]['focusPatientRecords']=sorted([r for r in data[policy]['records'] if r['patient']==patient],key=lambda r:r['assigned'])
            csvsave(f'{name}-{policy}-patient-timeline.csv',data[policy]['focusPatientRecords'])
        # Only call the earliest divergence same-state across trajectories if all earlier choices and the reconstructed state agree.
        common=None
        for da,db in zip(aa['decisions'],bb['decisions']):
            if (da['tMs'],da['patient'],da['selectedStep'],da['selectedRoom'])!=(db['tMs'],db['patient'],db['selectedStep'],db['selectedRoom']):
                if (da['tMs'],da['patient'],da['candidates'])==(db['tMs'],db['patient'],db['candidates']): common={'A':da,'B':db}
                break
        data['firstVerifiedCommonStateDivergence']=common
        save(f'{name}-timeline.json',data)
    scalar_metrics=[k for k,v in derived[0].items() if isinstance(v,(int,float)) and k!='seed']
    summaries=[]
    for w in WORKFLOWS:
        for p in PROFILES:
            for d in DELAYS:
                rr=[r for r in derived if cell(r)==(w,p,d)]
                for metric in scalar_metrics:
                    va=[[next(r for r in rr if r['seed']==s and r['policy']==policy)[metric] for s in SEEDS] for policy in (A,B)]
                    summaries.append(dict(workflow=w,processingProfile=p,delay=d,metric=metric,**compare(*va)))
    save('behavior-comparisons.json',summaries)
    save('analysis-verification.json',{'runsReconstructed':1080,'pairsVerified':540,'cells':18,'seedsPerCell':30,'eventsRead':1080*4700,
        'recordedDecisionsVerified':540000,'selectedAndShadowChoicesVerified':1080000,'originalMetricComparisonsPassed':True,
        'originalAggregatesMatched':True,'metricIdentitiesVerifiedEveryPair':True,'traceOrderVerified':True,
        'simulatorImports':[],'newSimulationRuns':0,'benchmarkExecutions':0,'representativeSeedRuleVerified':True})
    print('Analysis complete; no simulation execution',flush=True)

def integrity():
    files=load(HERE/'protected-before.json'); changed=[f['path'] for f in files if not (ROOT/f['path']).exists() or sha(ROOT/f['path'])!=f['sha256']]
    assert not changed,changed
    save('integrity-after.json',dict(protectedFiles=len(files),changedFiles=changed,originalVerificationSha256=sha(SOURCE/'independent-verification.json'),noExistingFilesModified=True))
    print(f'Integrity: {len(files)} original files unchanged')

if __name__=='__main__':
    parser=argparse.ArgumentParser(); parser.add_argument('stage',choices=['audit','analyze','integrity']); args=parser.parse_args()
    {'audit':audit,'analyze':analyze,'integrity':integrity}[args.stage]()

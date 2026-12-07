"""Summaries, figures and independent checks of PA-3 derived recorded data."""
import os, sys, math, statistics as st
from collections import Counter
from pathlib import Path
sys.dont_write_bytecode=True
import core as c
os.environ['MPLCONFIGDIR']=str(c.HERE/'validation/matplotlib-cache')
sys.path.insert(0,str(c.ROOT/'artifacts/prearrival-python'))
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.patches import Patch

BLUE,TEAL,GRAY='#2563eb','#0d9488','#94a3b8'
META=('workflow','processingProfile','delay','seed','policy')
def read(name):return c.load(c.HERE/name)
def write(name,s):c.outpath(name).write_text(s,encoding='utf-8')
def label(cell):return '/'.join([cell[0][:3], 'Hom' if cell[1]=='HOMOGENEOUS' else 'Het',cell[2]])

def validate():
    runs=read('results/run-metrics.json'); stats=read('results/per-scenario-metrics.json'); rooms=read('results/room-metrics.json')
    idx={c.runkey(r):r for r in runs}; ri={(c.runkey(r),r['room']):r for r in rooms}
    assert len(idx)==1080 and len(ri)==10800
    for r in stats:
        aa,bb=[[idx[c.cell(r)+(s,p)][r['metric']] for s in c.SEEDS] for p in (c.A,c.B)]
        dd=[y-x for x,y in zip(aa,bb)];mean=sum(dd)/30;sd=math.sqrt(sum((x-mean)**2 for x in dd)/29);half=2.045229642132753*sd/math.sqrt(30)
        for k,v in [('meanA',sum(aa)/30),('meanB',sum(bb)/30),('meanDelta',mean),('ci95Low',mean-half),('ci95High',mean+half)]:c.close(v,r[k])
    patients=0;intervals=0
    for n,row in enumerate(runs):
        fn=f'{c.ident(row)}-{row["policy"]}.json.gz'; timeline=read('timelines/room-states/'+fn);pp=read('timelines/patients/'+fn)
        vv=timeline['intervals'];intervals+=len(vv);window=row['makespanSeconds']*1000
        assert vv[0][0]==0 and all(vv[i][1]==vv[i+1][0] for i in range(len(vv)-1))
        c.close(vv[-1][1],window)  # seconds→milliseconds introduces binary floating-point rounding
        for i,room in enumerate(timeline['roomOrder']):
            rr=ri[c.runkey(row),room];busy=sum((b-a)*s[i][2] for a,b,s in vv)/1000
            c.close(busy,rr['busySeconds']);c.close(window/1000-busy,rr['idleSeconds'])
            for k,f in [(0,'meanPrearrival'),(1,'meanPhysicalQueue')]:c.close(sum((b-a)*s[i][k] for a,b,s in vv)/window,rr[f])
            assert all(all(x>=0 for x in s[i]) and s[i][2] in (0,1) for _,_,s in vv)
        for p in pp['patients']:
            patients+=1;rr=p['records'];assert len({r['step'] for r in rr})==5
            c.close(p['losSeconds'],sum(p[k] for k in ('arrivalToFirstAssignmentSeconds','betweenServiceAndNextAssignmentSeconds','prearrivalSeconds','physicalWaitSeconds','serviceSeconds')))
            assert all(rr[j]['end']<=rr[j+1]['assigned'] for j in range(4))
            for r in rr:assert r['ready']<=r['assigned']<=r['checked']<=r['start']<r['end']
        if (n+1)%360==0:print(f'Independent aggregate verification {n+1}/1080',flush=True)
    # Small pure-analysis checks: no trajectories generated.
    assert c.correlation([1,2,3],[3,2,1])==-1 and c.correlation([1,1],[2,3]) is None
    steps=[{'id':'x','dependencies':[],'expectedAverageProcessTimeSeconds':2},{'id':'y','dependencies':['x'],'expectedAverageProcessTimeSeconds':3}]
    assert c.paths_from_dag(steps)['structuralCriticalExpectedSeconds']==5
    assert c.paired([1]*30,[2]*30)['meanDelta']==1
    checks=read('validation/reconstruction-checks.json');assert checks['events']==5076000 and checks['decisions']==540000
    c.save('validation/independent-checks.json',dict(runs=1080,patients=patients,rooms=10800,positiveDurationStateIntervals=intervals,pairedIntervalsIndependentlyVerified=len(stats),tCriticalDf29=2.045229642132753,testsPassed=3,newSimulations=0))

def synthesize():
    stats=read('results/per-scenario-metrics.json');ix={(c.cell(r),r['metric']):r for r in stats};cross=read('results/cross-trajectory-comparisons.json');evidence=[]
    def m(cell,name):return ix[cell,name]
    for cell in c.CELLS:
        gap=m(cell,'commitmentImbalance');q=m(cell,'physicalQueueImbalance');los=m(cell,'losMeanSeconds');idle=m(cell,'idleWithCommitmentsRoomSeconds');tail=m(cell,'makespanSeconds')
        changed=st.mean(r['patientsWithDifferentOrder'] for r in cross if c.cell(r)==cell)
        specs=[('H1','Strong descriptive support' if gap['positiveSeeds']>=24 and q['positiveSeeds']>=24 else 'Limited descriptive support' if gap['positiveSeeds']>=24 else 'Not supported',[gap,q,m(cell,'assignmentCountGap')],
                'Concentration and congestion are distinct; lower LOS under B can coexist with higher imbalance.'),
            ('H2','Directly established',[m(cell,'stepDisagreementRate'),m(cell,'roomOnlyDisagreementRate')],f'{changed:.2f}/100 patients change order per pair; sequential order must remain identical. Causal outcome share unavailable.'),
            ('H3','Not identifiable' if cell[0]!='PARTIAL' else 'Strong descriptive support' if m(cell,'terminalReadyToStartSeconds')['negativeSeeds']>=24 and los['negativeSeeds']>=24 and changed>0 else 'Limited descriptive support' if los['negativeSeeds']>0 and changed>0 else 'Not supported',
                [m(cell,'terminalReadyAfterArrivalSeconds'),m(cell,'terminalReadyToStartSeconds'),m(cell,'terminalPhysicalWaitSeconds')] if cell[0]=='PARTIAL' else [los],
                'Earlier first hospital terminal start is not earlier mean patient eligibility. Step order, room choice and queue history change together.'),
            ('H4','Not identifiable',[idle,m(cell,'idleWhileSiblingQueuedRoomSeconds'),m(cell,'feasibleOwnQueueIdleRoomSeconds')],
                'No positive-duration idle with its own checked-in queue. Sibling queues have binding assignments; different-history avoidability cannot be observed.'),
            ('H5','Directly established',[los,tail,m(cell,'completionP95Seconds')],
                ('Mean/tail tradeoff has strong descriptive consistency. ' if los['negativeSeeds']>=24 and tail['positiveSeeds']>=24 else 'The mean/tail tradeoff is not uniformly present in this cell. ')+'Throughput uses last completion as denominator; service attribution is not isolated.')]
        for h,classification,measurements,contra in specs:
            evidence.append(dict(workflow=cell[0],processingProfile=cell[1],delay=cell[2],mechanism=h,classification=classification,
                observedEffects=[{k:r[k] for k in ('metric','meanA','meanB','meanDelta','ci95Low','ci95High','positiveSeeds','negativeSeeds','pearsonPairedDeltaWithLos','pearsonPairedDeltaWithP95')} for r in measurements],
                supportingEventEvidence='results/decisions; timelines/room-states; timelines/patients; timelines/idle-intervals (stable run/patient/step IDs)',
                contradictingEvidence=contra,confidenceInInterpretation=classification,
                unresolvedConfounders='Coupled step/room selection and endogenous queue history; workload differs across profiles; no intervened alternative outcome.',
                losDifferenceSeconds=los['meanDelta']))
    assert len(evidence)==90;c.save('results/mechanism-evidence.json',evidence)
    c.csvsave('results/mechanism-evidence.csv',[dict(**{k:v for k,v in r.items() if k!='observedEffects'},observedEffects=__import__('json').dumps(r['observedEffects'])) for r in evidence])
    lines=['# Mechanism evidence','All deltas are B − A. Classification follows analysis/definitions.json. Directly established applies only to the stated measured property or identity, never to independent causal contribution. Each numeric interval is exploratory, unadjusted, paired across 30 seeds.','| Cell | Mechanism | Classification | Evidence: mean Δ [95% CI]; positive/negative seeds; r(ΔLOS), r(ΔP95 wait) | Contradiction / limitation |','|---|---|---|---|---|']
    for r in evidence:
        text=[]
        for x in r['observedEffects']:
            def fmt(v):return 'undefined' if v is None else f'{v:.3f}'
            text.append(f"{x['metric']}: {x['meanDelta']:.3f} [{x['ci95Low']:.3f}, {x['ci95High']:.3f}]; {x['positiveSeeds']}/{x['negativeSeeds']}; {fmt(x['pearsonPairedDeltaWithLos'])}, {fmt(x['pearsonPairedDeltaWithP95'])}")
        lines.append(f"| {label(c.cell(r))} | {r['mechanism']} | {r['classification']} | {'; '.join(text)} | {r['contradictingEvidence']} |")
    write('mechanism-evidence.md','\n\n'.join(lines[:2])+'\n\n'+'\n'.join(lines[2:])+'\n')
    return ix,evidence

def charts(ix,evidence):
    plt.rcParams.update({'font.size':10,'axes.spines.top':False,'axes.spines.right':False,'figure.dpi':130,'savefig.dpi':160})
    runs=read('results/run-metrics.json'); services=read('results/service-timing.json');pairs=read('results/per-seed-paired-differences.json');sources=[]
    def finish(fig,name,source):
        fig.tight_layout(rect=(0,.025,1,.965))
        for ext in ('png','svg','pdf'):fig.savefig(c.outpath(f'charts/{name}.{ext}'),bbox_inches='tight')
        plt.close(fig);sources.append(dict(chart=name,data=source))
    def pairedplot(metric,name,title,unit='count'):
        fig,ax=plt.subplots(figsize=(10,7));rs=[ix[x,metric] for x in c.CELLS]
        for y,r in enumerate(rs):
            color=TEAL if r['ci95High']<0 else BLUE if r['ci95Low']>0 else GRAY
            ax.errorbar(r['meanDelta'],y,xerr=[[max(0,r['meanDelta']-r['ci95Low'])],[max(0,r['ci95High']-r['meanDelta'])]],fmt='o',color=color,capsize=3)
        ax.axvline(0,color=GRAY,lw=1);ax.set(yticks=range(18),yticklabels=[label(x) for x in c.CELLS],xlabel=f'B − A ({unit}); exploratory paired 95% CI',title=title);ax.invert_yaxis();ax.grid(axis='x',alpha=.2)
        finish(fig,name,[r for r in rs])
    pairedplot('commitmentImbalance','01-commitment-concentration','Outstanding pre-arrival concentration: within-service absolute room gap')
    pairedplot('physicalQueueImbalance','02-physical-queue-concentration','Physical queue concentration: within-service absolute room gap')
    fig,axes=plt.subplots(1,2,figsize=(13,8),sharey=True)
    for ax,metric,title in zip(axes,['stepDisagreementRate','roomOnlyDisagreementRate'],['Different READY step','Same step, different room']):
        for p,color,offset in [(c.A,BLUE,-.16),(c.B,TEAL,.16)]:
            vals=[st.mean(r[metric] for r in runs if c.cell(r)==x and r['policy']==p)*100 for x in c.CELLS]
            ax.barh([i+offset for i in range(18)],vals,height=.3,color=color,label='A trajectory' if p==c.A else 'B trajectory')
        ax.set(title=title,xlabel='Same-state selector disagreement (%)',yticks=range(18),yticklabels=[label(x) for x in c.CELLS]);ax.legend()
    axes[0].invert_yaxis();finish(fig,'03-step-room-divergence','results/run-metrics.json; stepDisagreementRate and roomOnlyDisagreementRate, 30 seed means')
    fig,axes=plt.subplots(1,2,figsize=(13,8),sharey=True)
    for ax,p,title in zip(axes,[c.A,c.B],['Policy A','Policy B']):
        data=[[st.mean(r['meanOrdinal'] for r in services if c.cell(r)==x and r['policy']==p and r['service']=='SERVICE_'+s) for s in 'ABCDE'] for x in c.CELLS]
        im=ax.imshow(data,vmin=1,vmax=5,cmap='Blues' if p==c.A else 'GnBu',aspect='auto');ax.set(xticks=range(5),xticklabels=list('ABCDE'),yticks=range(18),yticklabels=[label(x) for x in c.CELLS],title=title,xlabel='Service')
        for i,row in enumerate(data):
            for j,v in enumerate(row):ax.text(j,i,f'{v:.1f}',ha='center',va='center',color='white' if v>3.5 else 'black',fontsize=8)
    fig.suptitle('Mean execution ordinal (descriptive across 30 seed means)');finish(fig,'04-service-execution-order','results/service-timing.json: meanOrdinal')
    case=('PARTIAL','HOMOGENEOUS','S3');fig,axes=plt.subplots(1,3,figsize=(12,4))
    for ax,metric,title in zip(axes,['terminalReadyAfterArrivalSeconds','terminalReadyToStartSeconds','terminalFirstStartSeconds'],['Mean E READY after patient arrival','Mean E READY → service','First E start in hospital']):
        r=ix[case,metric];ax.bar(['A','B'],[r['meanA']/60,r['meanB']/60],yerr=[2.045229642132753*r['sdA']/math.sqrt(30)/60,2.045229642132753*r['sdB']/math.sqrt(30)/60],capsize=4,color=[BLUE,TEAL]);ax.set(title=title,ylabel='Minutes; seed-mean 95% CI')
    fig.suptitle('Partial / Homogeneous / S3 — different timing estimands');finish(fig,'05-dag-terminal-timing',[ix[case,m] for m in ['terminalReadyAfterArrivalSeconds','terminalReadyToStartSeconds','terminalFirstStartSeconds']])
    seed=20261019;pp={}
    for p in (c.A,c.B):pp[p]=read(f'timelines/patients/PARTIAL-HOMOGENEOUS-S3-{seed}-{p}.json.gz')['patients']
    patient=next(a['patient'] for a,b in zip(pp[c.A],pp[c.B]) if a['executionOrder']!=b['executionOrder'])
    fig,ax=plt.subplots(figsize=(12,4))
    for y,p,col in [(0,c.A,BLUE),(1,c.B,TEAL)]:
        pat=next(x for x in pp[p] if x['patient']==patient)
        for r in pat['records']:
            base=pat['arrivalMs'];left=(r['assigned']-base)/60000
            ax.broken_barh([(left,(r['checked']-r['assigned'])/60000)],(y-.25,.5),facecolors=GRAY,alpha=.5)
            ax.broken_barh([((r['checked']-base)/60000,(r['start']-r['checked'])/60000)],(y-.25,.5),facecolors=col,alpha=.25)
            ax.broken_barh([((r['start']-base)/60000,(r['end']-r['start'])/60000)],(y-.25,.5),facecolors=col)
            ax.text((r['start']+r['end']-2*base)/120000,y,r['step'][-1],ha='center',va='center',fontsize=9)
    ax.set(yticks=[0,1],yticklabels=['A','B'],xlabel='Minutes after patient arrival',title=f'Partial/Hom/S3, seed {seed}, {patient}: first changed-order patient by ID');ax.legend(handles=[Patch(color=GRAY,alpha=.5,label='Pre-arrival'),Patch(color=BLUE,alpha=.25,label='Physical queue'),Patch(color=BLUE,label='Service (letter)')],loc='upper left',bbox_to_anchor=(0,-.22),ncol=3)
    finish(fig,'06-partial-patient-timeline',dict(seed=seed,patient=patient,selection='PA-2 median-LOS seed; first patient by ID with changed order'))
    fig,ax=plt.subplots(figsize=(12,4));rows=[]
    for j,p in enumerate((c.A,c.B)):
        data=read(f'timelines/room-states/PARTIAL-HOMOGENEOUS-S3-{seed}-{p}.json.gz')
        for k,room in enumerate(['ROOM_E_1','ROOM_E_2']):
            y=j*2+k;i=data['roomOrder'].index(room);rows.append(('A' if j==0 else 'B')+' '+room)
            for a,b,s in data['intervals']:
                color=(BLUE if j==0 else TEAL) if s[i][2] else '#f59e0b' if s[i][0] else '#e2e8f0'
                ax.broken_barh([(a/60000,(b-a)/60000)],(y-.3,.6),facecolors=color)
    ax.set(yticks=range(4),yticklabels=rows,xlabel='Minutes from first arrival',title='Recorded E room activity: same representative seed');ax.legend(handles=[Patch(color=BLUE,label='A busy'),Patch(color=TEAL,label='B busy'),Patch(color='#f59e0b',label='Idle with commitment'),Patch(color='#e2e8f0',label='Idle without commitment')],ncol=4,loc='upper left',bbox_to_anchor=(0,-.22))
    finish(fig,'07-room-busy-idle',dict(seed=seed,rooms=['ROOM_E_1','ROOM_E_2']))
    pairedplot('idleWithCommitmentsRoomSeconds','08-idle-with-commitments','Idle room time with outstanding pre-arrival assignments','room-seconds')
    case=('INDEPENDENT','HETEROGENEOUS','S3');focus=[]
    for p in (c.A,c.B):
        for seed in c.SEEDS:focus.append((p,seed,read(f'timelines/patients/INDEPENDENT-HETEROGENEOUS-S3-{seed}-{p}.json.gz')['patients']))
    fig,ax=plt.subplots(figsize=(10,5))
    for p,col in [(c.A,BLUE),(c.B,TEAL)]:
        arrays=[sorted(v['completionMs']/60000 for v in pp) for pol,seed,pp in focus if pol==p]
        for a in arrays:ax.plot(a,[(i+1)/100 for i in range(100)],color=col,alpha=.12,lw=.7)
        ax.plot([st.mean(a[i] for a in arrays) for i in range(100)],[(i+1)/100 for i in range(100)],color=col,lw=2,label='A' if p==c.A else 'B')
    ax.set(xlabel='Completion timestamp (minutes from first arrival)',ylabel='Fraction completed',title='Independent/Het/S3: each seed CDF; bold mean order statistics');ax.legend();finish(fig,'09-patient-completion','timelines/patients, INDEPENDENT/HETEROGENEOUS/S3 all 60 runs; no patient-level inferential CI')
    fig,axes=plt.subplots(1,2,figsize=(12,5))
    for ax,field in zip(axes,['start','end']):
        for p,col in [(c.A,BLUE),(c.B,TEAL)]:
            arrays=[sorted(next(r[field] for r in v['records'] if r['step']=='SERVICE_D')/60000 for v in pp) for pol,seed,pp in focus if pol==p]
            for a in arrays:ax.plot(a,[(i+1)/100 for i in range(100)],color=col,alpha=.12,lw=.7)
            ax.plot([st.mean(a[i] for a in arrays) for i in range(100)],[(i+1)/100 for i in range(100)],color=col,label='A' if p==c.A else 'B')
        ax.set(xlabel='Minutes from first arrival',ylabel='Fraction of service D episodes',title='Service D '+('start' if field=='start' else 'completion'));ax.legend()
    finish(fig,'10-slow-service-distribution','timelines/patients, INDEPENDENT/HETEROGENEOUS/S3 all 60 runs; per-seed curves')
    fig,axes=plt.subplots(6,3,figsize=(13,17))
    for ax,cell in zip(axes.flat,c.CELLS):
        pp=[p for p in pairs if c.cell(p)==cell];ax.scatter([r['delta']['assignmentCountGap'] for r in pp],[r['outcomes']['losSeconds']/60 for r in pp],color=TEAL,s=16,alpha=.7);ax.axvline(0,color=GRAY,lw=.7);ax.axhline(0,color=GRAY,lw=.7);ax.set(title=label(cell),xlabel='Δ assignment-count gap',ylabel='Δ mean LOS (min)')
    fig.suptitle('Paired seed associations (B − A); no causal regression or pooled inference');finish(fig,'11-los-concentration-association','results/per-seed-paired-differences.json, each dot one paired seed')
    codes={'Directly established':0,'Strong descriptive support':1,'Limited descriptive support':2,'Not supported':3,'Not identifiable':4};letters=['D','S','L','N','I']
    grid=[[codes[next(r['classification'] for r in evidence if c.cell(r)==cell and r['mechanism']==h)] for h in ['H1','H2','H3','H4','H5']] for cell in c.CELLS]
    fig,ax=plt.subplots(figsize=(10,8));ax.imshow(grid,cmap='Greys',vmin=-2,vmax=6,aspect='auto');ax.set(xticks=range(5),xticklabels=['H1 concentration','H2 decisions','H3 merge','H4 avoidability','H5 completion'],yticks=range(18),yticklabels=[label(x) for x in c.CELLS],title='Evidence classification — measured properties, not causal contributions')
    for i,row in enumerate(grid):
        for j,v in enumerate(row):ax.text(j,i,letters[v],ha='center',va='center',color='black' if v<3 else 'white')
    fig.text(.5,.01,'D directly established · S strong descriptive · L limited descriptive · N not supported · I not identifiable',ha='center',fontsize=9)
    finish(fig,'12-mechanism-evidence',evidence)
    c.save('charts/chart-data.json',sources)

if __name__=='__main__':
    validate();ix,evidence=synthesize();charts(ix,evidence)
    print('Independent checks, 90 evidence rows, and 12 figures complete',flush=True)

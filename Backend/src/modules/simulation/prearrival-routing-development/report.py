"""Prespecified development presentation and resource accounting; no simulator or holdout access."""
from analyze import *
sys.path.insert(0,str(ROOT/'artifacts/prearrival-python'))
os.environ['MPLCONFIGDIR']=str(OUT/'plot-cache')
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt

def table(headers, rows): return '| '+' | '.join(headers)+' |\n|'+'|'.join(['---']*len(headers))+'|\n'+'\n'.join('| '+' | '.join(map(str,r))+' |' for r in rows)+'\n'
def fmt(x,n=3): return 'undefined' if x is None else f'{x:.{n}f}'

def main():
    cfg=load(OUT/'experiment-config.json'); exe=load(OUT/'execution-summary.json'); analysis=load(OUT/'analysis-summary.json'); verified=load(OUT/'archive-verification.json'); lock=load(OUT/'lock.json')
    assert all(x['status']=='PASS' for x in [exe,analysis,verified])
    for f in lock['sources']: assert digest(ROOT/f['path'])==f['sha256']
    rows=[json.loads(s) for s in (OUT/'run-index.jsonl').read_text().splitlines()]
    summary=list(csv.DictReader((OUT/'algorithm-comparison.csv').open(encoding='utf-8')))
    pairedrows=list(csv.DictReader((OUT/'pooled-policy-comparisons.csv').open(encoding='utf-8')))
    safety=list(csv.DictReader((OUT/'safety-screens.csv').open(encoding='utf-8')))
    figdir=OUT/'figures'; figdir.mkdir(exist_ok=True)
    labels=cfg['algorithms']; colors=['#176b87','#64a6bd','#da9b44','#9670a3','#708678']
    pooled={}
    for a in labels:
        byseed={s:[r for r in rows if r['arm']=='B_PREARRIVAL' and r['algorithm']==a and r['seed']==s] for s in cfg['seeds']}
        assert all(len(v)==72 for v in byseed.values())
        pooled[a]={m:[st.mean(r['metrics'][m] for r in byseed[s]) for s in cfg['seeds']] for m in METRICS}
    def bars(ax,m,title):
        vv=[st.mean(pooled[a][m]) for a in labels]; hh=[critical(9)*st.stdev(pooled[a][m])/math.sqrt(10) for a in labels]
        ax.bar(range(5),vv,yerr=hh,color=colors,capsize=4)
        ax.set_xticks(range(5),['SYSTEM','Shortest\nQueue','Round\nRobin','Least\nUtilised','Random']); ax.set_ylabel('Seconds'); ax.set_title(title)
        ax.grid(axis='y',alpha=.2); ax.set_axisbelow(True)
    for m,name,title in [('meanPhysicalWaitSeconds','mean-wait','Mean physical queue wait'),('p95PhysicalWaitSeconds','p95-wait','P95 physical queue wait')]:
        fig,ax=plt.subplots(figsize=(8,4.7)); bars(ax,m,title)
        fig.text(.5,.015,'B arm: equal cell weights; ordinary 95% seed-cluster t intervals; development only',ha='center',fontsize=9)
        fig.tight_layout(rect=[0,.04,1,1]); fig.savefig(figdir/f'{name}.png',dpi=160); fig.savefig(figdir/f'{name}.svg'); plt.close(fig)
    fig,axes=plt.subplots(1,2,figsize=(12,4.7)); bars(axes[0],'meanLosSeconds','Mean patient LOS'); bars(axes[1],'p95LosSeconds','P95 patient LOS')
    fig.text(.5,.015,'P95s are per-run patient percentiles, then averaged. Marginal intervals are not safety bounds.',ha='center',fontsize=9)
    fig.tight_layout(rect=[0,.04,1,1]); fig.savefig(figdir/'los.png',dpi=160); fig.savefig(figdir/'los.svg'); plt.close(fig)
    rankrows=list(csv.DictReader((OUT/'algorithm-rankings.csv').open(encoding='utf-8')))
    cells=[(p,w,t,d) for p in cfg['profiles'] for w in cfg['workflows'] for t in cfg['intervals'] for d in cfg['delays']]
    mat=np.zeros((72,5))
    for i,(p,w,t,d) in enumerate(cells):
        for j,a in enumerate(labels): mat[i,j]=next(float(r['rank']) for r in rankrows if r['arm']=='B_PREARRIVAL' and r['profile']==p and r['workflow']==w and int(r['interval'])==t and r['delay']==d and r['algorithm']==a and r['metric']=='meanPhysicalWaitSeconds')
    fig,ax=plt.subplots(figsize=(8.5,19)); im=ax.imshow(mat,aspect='auto',vmin=1,vmax=5,cmap='viridis_r',interpolation='nearest')
    ax.set_xticks(range(5),['SYSTEM','SQ','RR','LU','RANDOM']); ax.set_yticks(range(72),[f'{p[:3]} / {w[:3]} / {t}s / {d}' for p,w,t,d in cells],fontsize=7)
    for i in range(72):
        for j in range(5): ax.text(j,i,str(int(mat[i,j])),ha='center',va='center',fontsize=7,color='white' if mat[i,j]>=3 else 'black')
    ax.set_title('Mean physical wait: descriptive ranks across all 72 B cells\nTies share rank; no universal winner or confirmatory cell claims')
    fig.colorbar(im,ax=ax,fraction=.03,pad=.03,label='Rank (lower is better)'); fig.tight_layout(); fig.savefig(figdir/'algorithm-rankings.png',dpi=130); fig.savefig(figdir/'algorithm-rankings.svg'); plt.close(fig)
    primary=analysis['primaryHypotheses']; nom=analysis['nomination']; verdict=nom['verdict']
    pt=table(['Hypothesis','Signed mean Δ (s)','Paired SD','95% CI','p','Holm p','Sensitivity flags'],[[h['id'],fmt(h['meanDelta']),fmt(h['pairedSD']),f"[{fmt(h['ci95Low'])}, {fmt(h['ci95High'])}]",fmt(h['pUnadjusted'],8),fmt(h['pHolm'],8),'; '.join(h['sensitivityFlags']) or 'none'] for h in primary])
    pooled_table=table(['Algorithm','Mean wait (s)','P95 wait (s)','Mean LOS (s)','P95 LOS (s)','READY→service (s)'],[[a]+[fmt(st.mean(pooled[a][m])) for m in PRIMARY_METRICS] for a in labels])
    candidates=table(['Algorithm','Mean wait Δ%','P95 wait Δ%','Mean LOS Δ%','Point failures /365','Bound failures /365','Nomination screen'],[[a,fmt(v['pooledChangesPct']['meanPhysicalWaitSeconds']),fmt(v['pooledChangesPct']['p95PhysicalWaitSeconds']),fmt(v['pooledChangesPct']['meanLosSeconds']),v['pointSafetyFailures'],v['simultaneousBoundFailures'],'PASS' if v['developmentScreenPass'] else 'FAIL'] for a,v in nom['candidates'].items()])
    conclusions=[]
    for h in primary:
        favorable=h['positiveFavors'] if h['meanDelta']>0 else ('SHORTEST_QUEUE' if h['id']=='H1' else 'SYSTEM' if h['id']=='H2' else 'EXCLUDED_COMMITMENTS')
        conclusion='Holm-supported development effect' if h['holmReject'] and not h['sensitivityFlags'] else 'inconclusive after prespecified statistical/sensitivity screening'
        conclusions.append(f"- **{h['id']}:** signed difference {fmt(h['meanDelta'])}s favors {favorable}; {conclusion}. This is development evidence, not independent confirmation.")
    failedcells=Counter((r['algorithm'],r['metric']) for r in safety if r['scope']=='cell' and r['pointPass']=='False')
    harms=table(['Algorithm','Endpoint','Cells failing point limit'],[[a,m,n] for (a,m),n in sorted(failedcells.items())]) if failedcells else 'No cell point limits failed.\n'
    negative=[]
    with (OUT/'exploratory-paired-comparisons.csv').open(encoding='utf-8') as f:
        for r in csv.DictReader(f):
            if r['arm']=='B_PREARRIVAL' and r['contrast']=='policy minus SYSTEM' and r['metric']=='meanPhysicalWaitSeconds': negative.append(r)
    exploratory=table(['Algorithm','Lower mean cells','Higher mean cells','Tied cells'],[[a,sum(float(r['meanDelta'])< -1e-8 for r in negative if r['algorithm']==a),sum(float(r['meanDelta'])>1e-8 for r in negative if r['algorithm']==a),sum(abs(float(r['meanDelta']))<=1e-8 for r in negative if r['algorithm']==a)] for a in labels if a!='SYSTEM'])
    resource_cpu=cfg['priorMeasuredCpuSeconds']+cfg['unmeteredPriorCpuReserveSeconds']+lock['lockPreparationCpuSeconds']+exe['cpuSecondsIncludingStartup']+verified['cpuSecondsIncludingStartup']+analysis['cpuSeconds']+time.process_time()
    peak=max(exe['peakRssBytes'],verified['peakRssBytes'],analysis['peakRssBytes'],memory_peak(),404512768)
    report=f'''# Development efficacy report

Date: 2026-11-02. **{verdict} for independent holdout.** Nominee: **{nom['nominee'] or 'none'}**. The approved development matrix is complete. Holdout inputs and outcomes remain ungenerated.

## Execution and integrity

Exactly **6,720 development runs**, seeds 1832000001–1832000010, 100 patients and 500 steps/run: **672,000 completed visits /3,360,000 service records**. Arm totals: A_READY 1,200; A_FIFO 1,200; B_PREARRIVAL 3,600; C_NO_COMMITMENTS 720. No discarded, failed, substituted or additional runs. Each run has complete compressed inputs/results, a STARTED/COMPLETED ledger pair, independent event replay and a deterministic-content hash.

All **6,720 saved traces were reopened, checksum-verified and independently replayed** after execution. The 1,440 A_FIFO/B-S0 and B/C-S0 deterministic controls passed. Zero invalid actions, lifecycle/DAG/QR/FIFO violations, incomplete patients/steps or fallback actions. Locked source/config and protected working contents matched before and after execution. This certifies the controlled simulation contract, not full live-hospital equivalence.

No production routing, schema, API, protected research artifact, Hybrid policy, AI model, commit or push was changed. Existing unrelated working-tree changes were preserved. Only the new development module and development artifacts were written.

## Primary hypotheses: ten paired seed-domain observations each

{pt}
{chr(10).join(conclusions)}

H1 is SQ−SYSTEM in the 16 positive-delay heterogeneous Independent/Partial cells. H2 is SYSTEM−RR in the eight positive-delay homogeneous Sequential cells. H3 is C−B READY-to-service in all 48 positive-delay cells. Positive signs favor SYSTEM, RR and included commitments, respectively. Holm adjusts exactly these three tests at familywise alpha .05. Full seed differences, 98.3333% simultaneous intervals, 10,000 fixed-seed bootstrap sensitivity and leave-one-seed ranges appear in `primary-hypotheses.json`. No patients or cells were treated as independent replications. No development result is labeled confirmatory.

## All five algorithms: B arm, equal weights across all 72 cells

{pooled_table}

These pooled means are descriptive. Per-cell means, SDs and ordinary seed-level 95% intervals for all nine metrics in every arm are in `algorithm-comparison.csv` (**6,048 rows**). Paired SDs, effects and ordinary intervals for **9,288 exploratory contrasts/endpoints** are in `exploratory-paired-comparisons.csv`. Rankings for each endpoint/cell are in `algorithm-rankings.csv`. An ordinary interval or lower point mean does not establish a safe or general winner.

{exploratory}

Counts above are descriptive directions, not 72 independent significance tests. S0 controls can create ties; they remain in the registered broad nomination population. Mean/P95 waits and patient LOS need not rank algorithms identically. Mean LOS and mean physical wait are linked by the model's fixed-work identity; they are not independent replications.

## Prespecified nomination and safety screening

{candidates}

The frozen RR-before-SQ rule selected **{nom['nominee'] or 'no candidate'}**. Eligibility requires at least 2% pooled mean-wait improvement, at most 2% pooled P95-wait and mean-LOS deterioration, zero violations, and all 365 patient/cell **point** screens. Only RR and SQ are eligible; exploratory LU/RANDOM results cannot enter nomination. All failures are retained in `nomination.json`.

The registered 365 constraints comprise 72 cells×five duration metrics plus five pooled constraints. The new pooled P95 patient-LOS guard requires both ≤2% and ≤60s deterioration. Cell limits remain additive: mean wait 2%+30s; P95 wait 5%+60s; mean LOS 2%+60s; P95 patient LOS 5%+120s; READY-to-service 2%+60s. These are approved synthetic-research screening tolerances, not historical HYB-1 rules or clinical safety standards. `safety-screens.csv` includes every transformed paired mean/SD/95% CI, point pass and simultaneous one-sided alpha=.05/365 upper bound for each alternative. Bounds are a family within one candidate; no across-algorithm safety claim is made.

{harms}

Development nomination uses the approved point-screen rule. Simultaneous bounds are reported now and remain mandatory in independent confirmation; failure to establish a bound is not automatically proof of harm. A failed point limit identifies an observed excess over the research tolerance. Neither pooled improvement nor an exploratory favorable subgroup overrides a failed screen.

Matched-patient harm fractions/maxima are in `patient-harm-exploratory.csv`; concentration, check-in delay and drain summaries are in `congestion-diagnostics.csv`. Patient-level maxima are descriptive and are not replaced by step-level P95. Trace-level room integrals and idle-with-commitments diagnostics remain available. Idle beside a committed room is not automatically avoidable under binding assignments.

## What the arm comparisons identify

A_READY→A_FIFO changes queue discipline and completion-tie serialization. A_FIFO→B adds modeled assignment-to-successful-check-in delay while retaining FIFO; zero-delay equivalence is explicitly checked. B→C changes only SYSTEM commitment accounting, retaining early assignment and QR. Archived immediate-enqueue findings cannot be treated as production effects. Cell-specific delay/load interactions and concentration associations remain exploratory, not isolated causal mediation.

## Resource budget and limitations

Development simulation/orchestration CPU: **{exe['cpuSecondsIncludingStartup']:.3f}s**; wall time **{exe['wallSeconds']:.3f}s**. Saved-trace verification CPU: **{verified['cpuSecondsIncludingStartup']:.3f}s**. Analysis CPU: **{analysis['cpuSeconds']:.3f}s**. Measured prior qualification CPU 45.719s plus a conservative **600s reserve for unmetered earlier work** is charged to the cumulative 8 CPU-hour cap. Including lock checks and report generation so far, accounted CPU is **{resource_cpu:.3f}s ({resource_cpu/3600:.3f}h)**. Recorded peak memory across measured stages is **{peak/1024**2:.1f}MiB**, below 2GiB. Final disk/CPU totals and source/config digests are sealed in `final-manifest.json`. Stop-before-overrun projections were checked throughout; no resource cap was expanded.

Ten seed clusters provide limited inference; simultaneous safety bounds can be wide. Fixed 100-visit synthetic batches, always-available rooms, successful symbolic QR, room-independent travel/service draws, no no-shows/cancellations/manual priority and non-steady-state full-drain measurement limit external validity. The heterogeneous profile has 64% more expected work. Seed audit is repository-based and cannot exclude off-repository seed use. No real hospital or clinical benefit is established.

## Stop disposition

**{verdict}.** {'No candidate satisfies the registered development nomination rule, so stop before holdout. No holdout execution is justified under this protocol.' if nom['nominee'] is None else 'The frozen nominee may be considered only after separate explicit holdout approval and a confirmation lock; no holdout execution is authorized by this report.'}

No hypothesis/domain/metric/margin/seed/priority was changed after outcomes. The protected holdout seeds 1833000001–1833000030 have no generated inputs or outcomes. Do not tune a Hybrid to rescue a negative result. A new study would require a new reviewed question and independent split.

## Reproduction

See `README.md` for exact commands, immutable lock, environment details and guarded archived-data verification. Original full simulation execution is recorded, not permission to rerun or overwrite artifacts. Analysis can be checked from saved data without any simulator or holdout access.

## Figures

![Mean physical wait](figures/mean-wait.png)
![P95 physical wait](figures/p95-wait.png)
![Patient LOS](figures/los.png)
![Descriptive cell rankings](figures/algorithm-rankings.png)
'''
    (OUT/'development-report.md').write_text(report,encoding='utf-8')
    (OUT/'holdout-recommendation.md').write_text(f"# Holdout recommendation\n\n**{verdict}.** Nominee: {nom['nominee'] or 'none'}.\n\n"+('No RR/SQ candidate passed the unchanged development rule. Stop before holdout; do not generate holdout inputs or outcomes. ' if nom['nominee'] is None else 'Request separate approval before locking or executing the independent holdout. ')+"Full failures, safety limits and primary results are in development-report.md and nomination.json. No Hybrid or production change is authorized.\n",encoding='utf-8')
    cpu=time.process_time(); peak=max(peak,memory_peak())
    assert resource_cpu+cpu<cfg['cpuSecondsCap'] and peak<cfg['rssBytesCap']
    save('report-resources.json',dict(cpuSeconds=cpu,wallSeconds=time.perf_counter()-started,peakRssBytes=peak,matplotlib=matplotlib.__version__,numpy=np.__version__,python=sys.version))
    print(json.dumps(dict(report='development-report.md',verdict=verdict,nominee=nom['nominee'])))

if __name__=='__main__':
    try: main()
    except Exception as e:
        save('STOP-report-failure.json',dict(error=repr(e),holdoutRuns=0)); raise

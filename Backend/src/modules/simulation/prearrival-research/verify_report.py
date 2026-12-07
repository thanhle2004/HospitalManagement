"""Independent standard-library replay/statistics verification and SVG/Markdown reporting."""
import gzip
import hashlib
import json
import math
from pathlib import Path
import statistics as st
import sys

OUT = Path(sys.argv[1])
ROOT = Path(__file__).resolve().parents[5]


def load(path):
    return json.loads(Path(path).read_text(encoding='utf-8-sig'))


def close(a, b):
    assert math.isclose(a, b, rel_tol=1e-10, abs_tol=1e-7), (a, b)


def t_critical():
    # Independent numerical integration of Student-t density, df=29.
    df = 29
    c = math.exp(math.lgamma((df + 1) / 2) - math.lgamma(df / 2)) / math.sqrt(df * math.pi)
    def cdf(x):
        n = 2000
        h = x / n
        f = lambda z: c * (1 + z*z/df) ** (-(df+1)/2)
        return .5 + h/3 * (f(0) + f(x) + sum((4 if i % 2 else 2)*f(i*h) for i in range(1,n)))
    lo, hi = 0., 5.
    for _ in range(45):
        mid = (lo + hi)/2
        if cdf(mid) < .975: lo = mid
        else: hi = mid
    return (lo + hi)/2


def verify():
    rows, aggregated, pairs = (load(OUT / x) for x in ('raw-runs.json', 'aggregated-results.json', 'paired-differences.json'))
    assert len(rows) == 1800 and len(pairs) == 900
    assert len(list((OUT/'inputs').glob('*.json.gz')))==900
    assert len(list((OUT/'traces').glob('*.json.gz')))==1800
    index = {(r['workflow'], r['processingProfile'], r['delay'], r['seed'], r['policy']): r for r in rows}
    assert len(index) == 1800
    policy_a, policy_b = 'SYSTEM_WITH_PREARRIVAL', 'SYSTEM_WITHOUT_PREARRIVAL'
    for pair in pairs:
        k = tuple(pair[x] for x in ('workflow', 'processingProfile', 'delay', 'seed'))
        a,b = index[k+(policy_a,)], index[k+(policy_b,)]
        assert a['fingerprint'] == b['fingerprint'] == pair['fingerprint']
        for metric, value in pair['delta'].items(): close(value,b['metrics'][metric]-a['metrics'][metric])
        if pair['delay'] == 'S0': assert a['metrics'] == b['metrics']
    critical = t_critical()
    for g in aggregated:
        aa,bb = [],[]
        for seed in range(20261001,20261031):
            k = (g['workflow'],g['processingProfile'],g['delay'],seed)
            aa.append(index[k+(policy_a,)]['metrics'][g['metric']]); bb.append(index[k+(policy_b,)]['metrics'][g['metric']])
        dd = [b-a for a,b in zip(aa,bb)]
        for name, value in [('meanA',st.mean(aa)),('meanB',st.mean(bb)),('sdA',st.stdev(aa)),('sdB',st.stdev(bb)),('meanDelta',st.mean(dd)),('sdDelta',st.stdev(dd))]: close(g[name],value)
        close(g['ci95Low'], st.mean(dd)-critical*st.stdev(dd)/math.sqrt(30))
        close(g['ci95High'], st.mean(dd)+critical*st.stdev(dd)/math.sqrt(30))
        higher = g['metric'] in ('throughputPerHour','utilizationPct')
        assert g['bWins'] == sum(d > 1e-9 if higher else d < -1e-9 for d in dd)
        assert g['ties'] == sum(abs(d)<=1e-9 for d in dd)
        assert g['aWins']+g['bWins']+g['ties']==30
        if st.mean(aa): close(g['percentageDifference'],100*st.mean(dd)/st.mean(aa))
    event_count = 0
    for i, row in enumerate(rows):
        ident = '-'.join(str(row[x]) for x in ('workflow','processingProfile','delay','seed'))
        with gzip.open(OUT/'inputs'/f'{ident}.json.gz','rt') as f: inp=json.load(f)
        material={k:inp[k] for k in ('scenario','delay','delaysMs')}
        assert hashlib.sha256(json.dumps(material,separators=(',',':'),ensure_ascii=False).encode()).hexdigest()==row['fingerprint']
        ranges={'S0':[(0,0)],'S1':[(30000,60000)],'S2':[(120000,300000)],'S3':[(300000,900000)],'S4':[(30000,60000),(120000,300000),(300000,900000)]}
        assert all(any(lo<=v<=hi for lo,hi in ranges[row['delay']]) for v in inp['delaysMs'].values())
        with gzip.open(OUT/'traces'/f'{ident}-{row["policy"]}.json.gz','rt') as f: trace=json.load(f)
        assert trace['metrics']==row['metrics']
        arrivals, done, records, active, rooms = {}, {}, {}, {}, {}
        q=pre=0; qarea=parea=0; previous=min(p['arrivalTimeMs'] for p in inp['scenario']['patients'])
        service = {p['id']: p['serviceDurationsMs'] for p in inp['scenario']['patients']}
        deps = {s['id']:s['dependencies'] for s in inp['scenario']['steps']}
        for e in trace['events']:
            t,kind,p=e['t'],e['type'],e['patient']; event_count+=1
            assert t>=previous
            qarea+=q*(t-previous); parea+=pre*(t-previous); previous=t
            k=(p,e.get('step')); r=records.setdefault(k,{}) if 'step' in e else {}
            if kind=='VISIT_ARRIVAL': arrivals[p]=t
            elif kind=='READY':
                assert all('end' in records[(p,d)] for d in deps[e['step']]); r['ready']=t
            elif kind=='ASSIGNED':
                assert p not in active and 'ready' in r; active[p]=k; r['assigned']=t; r['room']=e['room']; pre+=1
            elif kind=='QR_ISSUED': assert 'assigned' in r; r['qr']=t
            elif kind=='PHYSICAL_ARRIVAL': assert 'qr' in r; r['arrival']=t
            elif kind=='QR_CONSUMED': assert r['arrival']==t; r['consumed']=t
            elif kind=='CHECKED_IN': assert r['consumed']==t; r['checked']=t; pre-=1
            elif kind=='QUEUE_ENTER': assert r['checked']==t; r['queue']=t; q+=1
            elif kind=='SERVICE_START':
                assert e['room'] not in rooms and 'queue' in r
                rooms[e['room']]=k; r['start']=t; q-=1
            elif kind=='SERVICE_COMPLETE':
                assert rooms.pop(e['room'])==k and active.pop(p)==k; r['end']=t
                assert t-r['start']==service[p][e['step']]
                assert r['checked']-r['assigned']==inp['delaysMs']['/'.join(k)]
            elif kind=='VISIT_COMPLETE':
                assert all('end' in records[(p,s)] for s in deps); done[p]=t
            assert q>=0 and pre>=0
        assert len(done)==100 and len(records)==500 and not active and not rooms and q==pre==0
        waits=sorted((r['start']-r['queue'])/1000 for r in records.values())
        window=max(done.values())-min(arrivals.values()); m=row['metrics']
        close(m['physicalWaitSeconds'],st.mean(waits)); close(m['p95PhysicalWaitSeconds'],waits[math.ceil(.95*len(waits))-1])
        close(m['readyToServiceSeconds'],st.mean((r['start']-r['ready'])/1000 for r in records.values()))
        close(m['losSeconds'],st.mean((done[p]-arrivals[p])/1000 for p in done))
        close(m['throughputPerHour'],len(done)*3600000/window)
        close(m['utilizationPct'],sum(r['end']-r['start'] for r in records.values())/(10*window)*100)
        close(m['meanPhysicalQueueLength'],qarea/window); close(m['meanPrearrivalCount'],parea/window)
        close(m['assignmentDelaySeconds'],st.mean((r['checked']-r['assigned'])/1000 for r in records.values()))
        close(sum(done[p]-arrivals[p] for p in done),sum(r['end']-r['assigned'] for r in records.values()))
        for rec in trace['records']:
            r=records[(rec['patient'],rec['step'])]
            for field in ('ready','assigned','checked','start','end'): assert rec[field]==r[field]
        for room in row['rooms']:
            rr=[r for r in records.values() if r['room']==room['id']]
            assert room['assignments']==len(rr)
            close(room['busyMs'],sum(r['end']-r['start'] for r in rr))
            close(room['utilizationPct'],room['busyMs']/window*100)
        if (i+1)%300==0: print(f'Independently replayed {i+1}/1800 runs',flush=True)
    protected=load(OUT/'protected-before.json')
    for item in protected: assert hashlib.sha256(Path(item['path']).read_bytes()).hexdigest().upper()==item['sha256'],item['path']
    result={'verifiedRuns':1800,'verifiedPairs':900,'replayedEvents':event_count,'protectedFilesUnchanged':len(protected),'independentTCriticalDf29':critical,'metricRecomputation':'all 1800 runs from uncapped events','statisticsRecomputation':'all scenario groups from raw runs'}
    (OUT/'independent-verification.json').write_text(json.dumps(result,indent=2)+'\n')
    return rows,aggregated,result


LABELS={'physicalWaitSeconds':'Average physical wait (s)','p95PhysicalWaitSeconds':'P95 physical wait (s)','readyToServiceSeconds':'READY-to-service (s)','losSeconds':'Average LOS (s)','throughputPerHour':'Throughput (visits/h)','utilizationPct':'Room utilization (%)'}
COLORS=['#2563eb','#ea580c','#16a34a','#9333ea','#dc2626','#0891b2']


def chart(aggregated):
    sys.path.insert(0,str(ROOT/'artifacts'/'prearrival-python'))
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    plt.rcParams.update({'svg.hashsalt':'prearrival-research-v1','font.size':10})
    groups=[(w,p) for w in ('INDEPENDENT','SEQUENTIAL','PARTIAL') for p in ('HOMOGENEOUS','HETEROGENEOUS')]
    fig,axes=plt.subplots(3,2,figsize=(15,12),layout='constrained')
    for ax,(metric,label) in zip(axes.flat,LABELS.items()):
        subset=[g for g in aggregated if g['metric']==metric]
        for j,(w,p) in enumerate(groups):
            values=[next(g for g in subset if g['workflow']==w and g['processingProfile']==p and g['delay']==f'S{k}') for k in range(5)]
            y=[g['meanDelta'] for g in values]
            err=[[g['meanDelta']-g['ci95Low'] for g in values],[g['ci95High']-g['meanDelta'] for g in values]]
            ax.errorbar([k+(j-2.5)*.025 for k in range(5)],y,yerr=err,color=COLORS[j],marker='o',markersize=4,linewidth=1.2,capsize=2,label=f'{w} / {p}')
        ax.axhline(0,color='#64748b',linestyle='--',linewidth=.8)
        ax.set_xticks(range(5),[f'S{k}' for k in range(5)])
        ax.set_title(label,loc='left'); ax.set_ylabel('B minus A'); ax.grid(alpha=.2)
    handles,labels=axes[0,0].get_legend_handles_labels()
    fig.legend(handles,labels,loc='outside lower center',ncol=3,fontsize=9)
    fig.suptitle('Pre-arrival accounting: paired differences and 95% Student-t intervals\n30 paired seeds per cell; time decreases favor B; throughput increases favor B',fontsize=15)
    fig.savefig(OUT/'paired-effects.svg',metadata={'Date':None})
    fig.savefig(OUT/'paired-effects.png',dpi=150)
    plt.close(fig)


def report(rows,agg,verification):
    tests=load(OUT/'test-results.json')
    extra=load(OUT/'lifecycle-tests.json')
    for field in ('numPassedTests','numFailedTests','numPassedTestSuites'):
        tests[field]+=extra[field]
    behavior=load(OUT/'policy-behavior.json')
    lines=['# PA-Research: pre-arrival workload accounting','',
      '## 1. Research question','',
      'Does counting active assignments before physical check-in improve ETA-based routing? A = SYSTEM_WITH_PREARRIVAL (production workload semantics); B = SYSTEM_WITHOUT_PREARRIVAL. Delta is B minus A. Both assign immediately when a visit has READY work and no active assignment. Only ETA accounting differs.','',
      '## 2. System semantics','',
      'See [audit.md](audit.md) for source-level findings. Production counts WAITING and CHECKED_IN in waitingCount, plus IN_PROGRESS. The research adapter calls the unchanged production MinEstimatedWaitingTimeStrategy. ETA has no residual-service, capacity divisor, travel forecast or own-service term. Ordering is ETA, step display order, room sort order, step ID, room ID. All ten simulated rooms remain eligible. A busy room can receive more assignments; capacity is one simultaneous service, not an assignment limit.','',
      'Steps progress LOCKED → READY → ASSIGNED (represented internally by assignment WAITING) → CHECKED_IN → IN_PROGRESS → COMPLETED. QR issuance precedes physical arrival; successful consumption precedes queue entry. Pre-arrival assignments remain active in both policies. Physical FIFO uses check-in order. In-service patients are excluded from physical waiting counts and included once in ETA.','',
      '## 3. Experimental methodology','',
      'The unchanged benchmark generator supplies INDEPENDENT, SEQUENTIAL and PARTIAL workflows; HOMOGENEOUS and HETEROGENEOUS profiles; 100 visits per run arriving every 10 seconds; five services and two rooms per service. Homogeneous expected durations are 300 s; heterogeneous A–E durations are 300, 600, 420, 900, 240 s. Realized service times use the existing keyed uniform ±20% sampling rounded to seconds and are independent of assigned room.','',
      'Seeds 20261001–20261030 are paired across policies. S0=0 s; S1=U(30,60) s; S2=U(120,300) s; S3=U(300,900) s; S4 chooses S1/S2/S3 with fixed probabilities 1/3 each, then samples that interval. Delays are rounded to milliseconds and keyed by seed/patient/service, never room or route order. S4 probabilities were specified before execution. Travel and QR handling are represented by their combined assignment-to-successful-check-in delay; QR processing itself is instantaneous.','',
      'Simultaneous events use completion, check-in, arrival priority and stable insertion order, then routing by patient ID, then service starts. S0 check-in occurs synchronously after assignment and before another decision. This removes artificial transient pre-arrival exposure in the zero-delay control. Production concurrency does not impose this exact deterministic ordering.','',
      'The observation window is first arrival through last completion, with full drain and no warmup. Physical wait and READY-to-service are means across 500 completed steps per run; LOS is across 100 visits. P95 uses nearest rank ceil(0.95n). Throughput divides completions by the full window in hours; utilization divides service busy time by ten room-capacity windows. READY-to-service includes time spent doing other eligible steps, not just travel and queueing. Queue and pre-arrival means are time-weighted hospital-wide counts; maxima are post-routing snapshots before service starts. Workload imbalance is the time-weighted population SD across ten rooms of actual active count × room expected seconds, including pre-arrivals for measurement under both policies.','',
      'The paired total service work and total assignment delay are fixed. Consequently, Delta average LOS = 5 × Delta average physical wait in this five-step model; these are not independent corroborating endpoints. Throughput and utilization also share the same completion-window denominator and fixed paired busy time. Mean pre-arrival count differs only through the window length because total pre-arrival person-time is fixed. These relationships constrain interpretation of secondary metrics. Each cell has 30 independent seed replications. Statistics use sample SD and paired Student-t intervals (29 degrees of freedom), with no patient-level pseudoreplication. Percent difference is (meanB−meanA)/meanA. Win/tie/loss uses a 1e−9 tolerance; lower is favorable for times, higher for throughput. Utilization and other secondary-metric win counts are descriptive and do not establish clinical benefit. No multiplicity adjustment or equivalence margin was specified.','',
      '## 4. Correctness validation','',
      f'Automated test execution: {tests["numPassedTests"]} passed, {tests["numFailedTests"]} failed; {tests["numPassedTestSuites"]} suites passed. See test-results.json for exact assertions. Runtime invariants reject duplicate active assignments, inconsistent room accounting, invalid lifecycle transitions, time reversal and incomplete visits. Independent Python verification replayed {verification["replayedEvents"]:,} events across all 1,800 runs, reconstructed primary metrics, verified all 900 pairs and all scenario statistics, and checked {verification["protectedFilesUnchanged"]:,} protected source/artifact hashes. The independent t critical value was numerically integrated rather than copied from the experiment. Twelve complete 100-patient runs (all three workflows, heterogeneous profile, S0 and S3, both policies, seed 20261001) were also rerun and matched every saved event, decision, record and metric exactly.','',
      '## 5. Results','',
      'Completed: **1,800 runs, 900 pairs, 180,000 visits and 900,000 services**. No incomplete visits, duplicate keys, missing pairs or failed invariants. Every S0 pair has exactly identical metrics. The following tables retain each workflow/profile/delay cell. Seconds are used for time metrics; utilization uses percentage points for Delta.','',
      '![Paired effects](paired-effects.png)','']
    delay_summary=[]
    lines += ['### Descriptive delay summary','', 'Equal-weight means across the six workflow/profile cells (180 runs per policy/delay). These pooled summaries are descriptive; inferential comparisons remain stratified below.','', '| Delay | Physical wait A / B (s) | LOS A / B (s) | READY-to-service B−A (s) | Throughput A / B (visits/h) |','|---|---:|---:|---:|---:|']
    for delay in ('S0','S1','S2','S3','S4'):
        summary={'delay':delay}
        for metric in LABELS:
            cells=[g for g in agg if g['delay']==delay and g['metric']==metric]
            summary[metric]={name:st.mean(g[name] for g in cells) for name in ('meanA','meanB','meanDelta')}
        delay_summary.append(summary)
        f=summary['physicalWaitSeconds']; l=summary['losSeconds']; t=summary['throughputPerHour']; r=summary['readyToServiceSeconds']
        lines.append(f'| {delay} | {f["meanA"]:.2f} / {f["meanB"]:.2f} | {l["meanA"]:.2f} / {l["meanB"]:.2f} | {r["meanDelta"]:.2f} | {t["meanA"]:.2f} / {t["meanB"]:.2f} |')
    (OUT/'delay-summary.json').write_text(json.dumps(delay_summary,indent=2)+'\n')
    lines.append('')
    for metric,label in LABELS.items():
        lines += [f'### {label}','','| Workflow | Profile | Delay | A mean ± SD | B mean ± SD | B−A [95% CI] | % difference | B win / tie / A win |','|---|---|---|---:|---:|---:|---:|---:|']
        for g in agg:
            if g['metric']!=metric:continue
            percent='undefined' if g['percentageDifference'] is None else f'{g["percentageDifference"]:.2f}%'
            lines.append(f'| {g["workflow"]} | {g["processingProfile"]} | {g["delay"]} | {g["meanA"]:.2f} ± {g["sdA"]:.2f} | {g["meanB"]:.2f} ± {g["sdB"]:.2f} | {g["meanDelta"]:.2f} [{g["ci95Low"]:.2f}, {g["ci95High"]:.2f}] | {percent} | {g["bWins"]}/{g["ties"]}/{g["aWins"]} |')
        lines.append('')
    lines += ['## 6. Policy behavior','',
      'Two disagreement measures answer different questions. Same-state disagreement evaluates both selectors on the exact observed state at each decision along each policy trajectory (no hypothetical rollout). Matched patient/service room disagreement compares the two completed trajectories and includes accumulated policy effects; their decision times and order can differ. Neither rate is presented as a causal effect at matching decision indices. All per-room assignment and busy-time distributions are in raw-runs.json. The assignment gap is the absolute count difference between the two rooms of each service, averaged over services and seeds; it is a descriptive imbalance measure.','',
      '| Workflow | Profile | Delay | Matched room disagreement | Same-state pair disagreement A / B | Workload imbalance A / B (s) | Mean within-service assignment gap A / B |','|---|---|---|---:|---:|---:|---:|']
    for w in ('INDEPENDENT','SEQUENTIAL','PARTIAL'):
        for p in ('HOMOGENEOUS','HETEROGENEOUS'):
            for d in ('S0','S1','S2','S3','S4'):
                relevant=[g for g in agg if (g['workflow'],g['processingProfile'],g['delay'])==(w,p,d)]
                disagreement=next(g for g in relevant if g['metric']=='sameStatePairDisagreementRate')
                imbalance=next(g for g in relevant if g['metric']=='workloadImbalanceSeconds')
                rate=st.mean(x['matchedPatientStepRoomDisagreementRate'] for x in behavior if (x['workflow'],x['processingProfile'],x['delay'])==(w,p,d))
                gaps=[]
                for policy in ('SYSTEM_WITH_PREARRIVAL','SYSTEM_WITHOUT_PREARRIVAL'):
                    rr=[r for r in rows if (r['workflow'],r['processingProfile'],r['delay'],r['policy'])==(w,p,d,policy)]
                    gaps.append(st.mean(abs(r['rooms'][i]['assignments']-r['rooms'][i+1]['assignments']) for r in rr for i in range(0,10,2)))
                lines.append(f'| {w} | {p} | {d} | {100*rate:.1f}% | {100*disagreement["meanA"]:.1f}% / {100*disagreement["meanB"]:.1f}% | {imbalance["meanA"]:.1f} / {imbalance["meanB"]:.1f} | {gaps[0]:.1f} / {gaps[1]:.1f} |')
    lines += ['','## 7. Interpretation','']
    for metric in ('physicalWaitSeconds','readyToServiceSeconds','losSeconds'):
        cells=[g for g in agg if g['metric']==metric and g['delay']!='S0']
        apos=sum(g['ci95Low']>0 for g in cells); bpos=sum(g['ci95High']<0 for g in cells)
        lines.append(f'For {LABELS[metric]}, among 24 nonzero-delay cells, {apos} unadjusted 95% intervals favor A, {bpos} favor B, and {24-apos-bpos} include zero. Mean B−A ranges from {min(g["meanDelta"] for g in cells):.2f} to {max(g["meanDelta"] for g in cells):.2f} seconds. These are cell-specific evidence, not a claim of universal superiority.')
        lines.append('')
    lines += ['Counting pre-arrivals can discourage sending additional patients to rooms with outstanding commitments. Excluding them can make those rooms appear empty and concentrate assignments before arrivals materialize. Conversely, outstanding commitments are not physically waiting: counting them can avoid a currently idle room, especially with long travel. The disagreement and workload summaries are descriptive evidence of these mechanisms; this experiment does not separately identify their causal contribution. Physical waiting alone cannot establish improved visit experience; READY-to-service and LOS include pre-check-in effects.','',
      '## 8. Limitations','',
      'This is a finite, high-load synthetic batch, not calibrated hospital demand. There are no no-shows, cancellations, optional skips, scanner outages, doctor breaks, manual queue overrides, appointment priorities or travel distances. The repository default QR lifetime is 1,800 s, exceeding the maximum 900 s configured delay. Every issued QR is valid at successful check-in under that default; custom shorter expiry/refresh configurations are outside this model. All patients complete all five services. Delays do not depend on selected room, congestion, mobility or previous location. Service times are keyed exogenous draws, not learned or correlated clinical distributions. Production permits a doctor to select a checked-in patient; the simulator assumes automatic, work-conserving FIFO. Existing benchmark behavior is not a production event-order oracle.','',
      'The production selector is reused, but repositories, transactions, live room eligibility and database concurrency are not executed. Thus A preserves the audited routing objective and workload semantics under the documented synthetic availability/lifecycle assumptions; it is not a full production emulator. CIs are unadjusted across many cells. No formal practical-equivalence test was prespecified. An interval containing zero does not prove equivalence.','',
      '## 9. Conclusion','',
      'S0 establishes exact equality within this simulator. For nonzero delays, use the cell-specific means, paired intervals and practical magnitudes above: neither an overall mean nor a single waiting metric establishes a universally superior policy. Production routing remains unchanged.','',
      '## Reproduction and files','',
      'Use both test commands in the module README, including the workspace cache option and local loopback access for API tests. From Backend, run `node -r ts-node/register src/modules/simulation/prearrival-research/experiment.ts <fresh-output-directory>`. The experiment refuses to overwrite completed raw results. Run the Python verifier with the output directory argument after copying protected-before.json, test-results.json and lifecycle-tests.json to that directory (run both test commands in the module README). See reproducibility.json for runtime, Git state and source hashes. Initial test attempts hit temporary-cache permissions and loopback restrictions before the final successful rerun; both failure records are retained. Backend TypeScript checking also passed.','',
      'New implementation files: simulator.ts, simulator.spec.ts, experiment.ts, verify_report.py and README.md in Backend/src/modules/simulation/prearrival-research. New results are entirely under docs/benchmark-results/prearrival-research-v1: config, full compressed inputs and event traces, raw JSON/CSV, paired differences, aggregates, policy behavior, test records, hash baseline, independent verification, chart, audit and this report. No pre-existing file was edited by this experiment. The existing AI dashboard was left untouched to preserve its in-progress research views.','']
    cells=[g for g in agg if g['metric']=='losSeconds' and g['delay']!='S0']
    best_a=max(cells,key=lambda g:g['meanDelta']); best_b=min(cells,key=lambda g:g['meanDelta'])
    conclusion=[f'For LOS, A has a lower mean in {sum(g["meanDelta"]>0 for g in cells)}/24 nonzero-delay cells and B in {sum(g["meanDelta"]<0 for g in cells)}/24. Unadjusted paired intervals exclude zero in favor of A in {sum(g["ci95Low"]>0 for g in cells)} cells and B in {sum(g["ci95High"]<0 for g in cells)} cells. Practical magnitudes and other outcomes must be considered alongside these counts.','']
    for label,g in [('Largest mean B−A LOS difference',best_a),('Smallest mean B−A LOS difference',best_b)]:
        conclusion += [f'{label}: {g["workflow"]}/{g["processingProfile"]}/{g["delay"]}: A={g["meanA"]:.2f} s, B={g["meanB"]:.2f} s, Delta={g["meanDelta"]:.2f} s ({g["percentageDifference"]:.2f}% relative to A), 95% CI [{g["ci95Low"]:.2f}, {g["ci95High"]:.2f}] s.','']
    conclusion += ['The policies are exactly equivalent for S0 in this experiment. Any nonzero-delay cell with a confidence interval spanning zero is inconclusive, not demonstrated equivalent. These conclusions apply to the specified workflows, processing profiles and synthetic workload; they do not justify changing production routing automatically.','']
    conclusion += ['LOS interval direction by scenario (A/B means the unadjusted 95% paired interval favors that policy; uncertain means it includes zero):','', '| Workflow | Profile | S1 | S2 | S3 | S4 |','|---|---|---|---|---|---|']
    for w in ('INDEPENDENT','SEQUENTIAL','PARTIAL'):
        for p in ('HOMOGENEOUS','HETEROGENEOUS'):
            labels=[]
            for d in ('S1','S2','S3','S4'):
                g=next(g for g in cells if (g['workflow'],g['processingProfile'],g['delay'])==(w,p,d))
                labels.append('A' if g['ci95Low']>0 else 'B' if g['ci95High']<0 else 'uncertain')
            conclusion.append('| '+' | '.join([w,p]+labels)+' |')
    conclusion += ['', 'A is favored for LOS in all short-delay cells and all sequential-workflow cells here. B has favorable LOS evidence for partial/homogeneous S2–S4, independent/heterogeneous S2–S3, and partial/heterogeneous S2 and S4. Independent/heterogeneous S4 is inconclusive. These findings are conditional on this experiment and the unadjusted intervals.','',
      'READY-to-service favors A in 22/24 nonzero-delay cells; B is favored only for partial/homogeneous S2 and S4. In particular, partial/homogeneous S3 gives B a shorter LOS but A a shorter average READY-to-service time. This reflects different ordering of parallel eligible steps: time spent performing another step is included in READY-to-service. Those outcomes should not be collapsed into a single waiting metric.','']
    at=lines.index('## Reproduction and files')
    lines[at:at]=conclusion
    (OUT/'report.md').write_text('\n'.join(lines),encoding='utf-8')


if __name__=='__main__':
    rows,aggregated,verification=verify(); chart(aggregated); report(rows,aggregated,verification)
    print(json.dumps(verification,indent=2))

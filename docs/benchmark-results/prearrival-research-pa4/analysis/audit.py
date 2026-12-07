import subprocess
from concurrent.futures import ThreadPoolExecutor
from common import *
assert not (HERE/'raw/new-runs.json').exists(),'Audit must precede outcome execution'
textfile('validation/git-status-before.txt',subprocess.check_output(['git','status','--short'],cwd=ROOT,text=True))
protected=set()
for folder in ('Backend/src','Backend/prisma','Backend/scripts','Frontend/src','Frontend/tests','Frontend/e2e','Frontend/e2e-live','docs','research_rl','contracts'):
 protected.update(p for p in (ROOT/folder).rglob('*') if p.is_file() and HERE not in p.parents and '__pycache__' not in p.parts)
for folder in ('Backend','Frontend','.'):
 protected.update(p for p in (ROOT/folder).glob('*') if p.is_file())
print(f'Hashing {len(protected)} protected files',flush=True)
baseline=[]
with ThreadPoolExecutor(max_workers=8) as pool:
 for i,(p,digest) in enumerate(zip(sorted(protected),pool.map(sha,sorted(protected)))):
  baseline.append(dict(path=p.relative_to(ROOT).as_posix(),sha256=digest))
  if (i+1)%1000==0:print(f'Hashed {i+1}/{len(protected)}',flush=True)
save('validation/protected-before.json',baseline)
hashes={r['path']:r['sha256'] for r in baseline}
counts={}
for folder in (V1,P2,P3):
 files=load(folder/'files-created.json')['files']
 for r in files:
  p=(ROOT if folder==V1 else folder)/r['path'];assert hashes.get(p.relative_to(ROOT).as_posix())==r['sha256'],str(p)
 counts[folder.name]=len(files)
rows=[r for r in load(V1/'raw-runs.json') if r['delay'] in DELAYS];assert len(rows)==1080 and len({h.runkey(r) for r in rows})==1080
assert rows==load(P2/'selected-runs.json')
index={h.runkey(r):r for r in rows}
for w in WF:
 for p in PROFILES:
  for d in DELAYS:
   for s in SEEDS:
    a,b=[index[(w,p,d,s,pol)] for pol in (A,B)];assert a['fingerprint']==b['fingerprint']
for r in load(P2/'statistical-comparisons.json'):
 aa,bb=[[index[cell(r)+(s,p)]['metrics'][r['metric']] for s in SEEDS] for p in (A,B)];fresh=h.compare(aa,bb,r['metric'] in ('throughputPerHour','utilizationPct'))
 for k in ('meanDelta','ci95Low','ci95High','pUnadjusted'):close(fresh[k],r[k])
save('validation/audit.json',dict(status='PASS',historicalRuns=1080,historicalPairs=540,manifestsVerified=counts,priorStatisticalRowsVerified=144,protectedFiles=len(protected),seriousComparabilityFailure=False))
save('experiment-config.json',dict(version='prearrival-research-pa4-v1',arrivalIntervalsSeconds=[10,30,60],newIntervals=[30,60],historicalInterval=10,patientCount=100,seeds=list(SEEDS),workflows=WF,profiles=PROFILES,delays=DELAYS,policies=[A,B],expectedNewRuns=2160,expectedHistoricalRuns=1080,expectedTotalRuns=3240,expectedPairs=1620,expectedCells=54,
 primaryMetrics=PRIMARY,secondaryMetrics=SECONDARY,percentile='nearest rank ceil(q*n)-1',delta='B-A',replication='paired seed, n=30 per cell',primaryHolm='Five separate families, 54 cells each, one per primary metric; alpha .05',
 interactionHolm='Exploratory: separate family per primary metric, 18 base cells x 3 within-seed contrasts =54; adjusted and raw p-values reported',secondaryTests='Exploratory, unadjusted; no confirmatory secondary significance claims',
 practicalThresholds=dict(relativePercent=[1,5,10],absoluteSeconds=[30,60,300],interpretation='Illustrative sensitivity only, no clinical validation. Mean-small and CI-contained-within-margin reported separately. Margins refer to A cell mean; not a formal equivalence claim.'),
 workload='High/Medium/Low are arrival-spacing labels. Arrival rate=3600/interval; offered work per total room capacity=sum expected seconds/(10*interval); bottleneck offered load=max expected seconds/(2*interval). Full-window utilization is observed separately.',
 historicalReuse='Read-only references; no High benchmark rerun; default inputs checked against all 540 archived input fixtures; engine and selector source hashes unchanged',seedStatus='Previously explored discovery seeds, not untouched validation'))
textfile('audit-and-change-impact.md','''# PA-4 audit and change impact

The sole intervention is deterministic patient arrival spacing: 10→30 or 60 seconds. A new research input wrapper delegates all sampling to unchanged makeInput, then changes patient arrivalTimeMs and recomputes derived scenario/input identities. Default 10-second inputs are returned untouched. No existing source file needs modification.

generateBenchmarkScenario creates P001–P100 at index×10,000 ms. Actual service durations are keyed `service-duration:patient:service`, uniform 0.8–1.2×expected seconds, rounded to whole seconds. makeInput independently creates check-in delay streams keyed `check-in-delay:patient/service`, rounded to milliseconds. SeededRng uses xmur3(seed::key) and a separate mulberry32 generator per key. Samples are materialized before event execution; event order cannot shift draws. Changing arrival spacing therefore preserves keyed service and delay samples exactly. Workflow changes dependencies; profile changes duration bounds; delay changes travel bounds. Same seed across those factors does not mean identical durations across different profiles or identical delays across different delay scenarios.

The simulator consumes materialized arrivals and samples, and calls the existing production selector. ETA is (checked-in + in-progress + optionally pre-arrival)×expected service seconds. Ties use ETA, step display order, room sort order, step ID, room ID. Same-time events process completion, check-in, arrival, then routing by patient index, then FIFO room starts. One active assignment per visit, QR transitions and DAG eligibility remain unchanged.

Metrics retain physical queue wait=start−queue entry, READY wait=start−READY, LOS=completion−arrival. Throughput=100×3600/(last completion−first arrival in seconds); utilization=busy room-seconds/(10×window)×100. Full drain and finite 100-patient startup effects remain. Nearest-rank percentiles match prior experiments. PA-3 concentration is time-averaged absolute pre-arrival count gap over each of five compatible room pairs; physical queue imbalance substitutes checked-in queue counts. Existing maxPhysicalQueueLength is the simulator's global pre-start queue snapshot maximum, not a per-room positive-duration peak.

Historical manifests and prior statistical tables must verify before execution. A focused input parity test checks every archived fixture. The preflight executes four actual new matrix runs (30/60 seconds, A/B, Independent/Homogeneous/S1, seed 20261001); successful traces are retained and reused, not rerun or counted twice. Independent event reconstruction must pass before the remaining matrix starts. No High simulation is necessary because its full inputs and all execution source hashes are unchanged.

Allowed changes: new research wrapper and runner/test code, and PA-4 artifacts. Existing production, frontend, schema, RNG, simulator, policies and historical outputs are protected by hashes. The working tree already contains unrelated changes; compare to captured baseline rather than Git HEAD. No commit or push.

The statistical plan is locked in experiment-config.json before new outcomes. Primary Holm families have 54 cells, unlike PA-2's 18. New interaction families are explicitly exploratory. Practical cutoffs are illustrative 1/5/10% and 30/60/300 seconds, not clinical thresholds. Seeds are reused discovery seeds. Cross-profile work remains confounded: 2460 versus 1500 expected seconds per patient.
''')
print('Historical audit and prespecified plan PASS',flush=True)

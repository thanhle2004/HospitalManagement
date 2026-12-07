from common import *
import subprocess,re
from concurrent.futures import ThreadPoolExecutor
assert not (HERE/'exploratory/raw').exists()
textfile('validation/git-status-before.txt',subprocess.check_output(['git','status','--short'],cwd=ROOT,text=True))
folders=['Backend/src','Backend/prisma','Backend/scripts','Frontend/src','Frontend/tests','Frontend/e2e','Frontend/e2e-live','docs','research_rl','contracts']
paths=subprocess.check_output(['rg','--files','--hidden','--no-ignore',*folders,'-g','!**/__pycache__/**','-g','!docs/benchmark-results/prearrival-research-pa5/**'],cwd=ROOT,text=True).splitlines()
files={ROOT/p for p in paths}
for folder in ('Backend','Frontend','.'):
 files.update(p for p in (ROOT/folder).glob('*') if p.is_file())
print(f'Hashing {len(files)} protected files',flush=True)
with ThreadPoolExecutor(max_workers=8) as pool:baseline=[dict(path=p.relative_to(ROOT).as_posix(),sha256=d) for p,d in zip(sorted(files),pool.map(sha,sorted(files)))]
save('validation/protected-before.json',baseline);hashes={r['path']:r['sha256'] for r in baseline};manifests={}
for folder in (V1,HERE.parent/'prearrival-research-pa2',HERE.parent/'prearrival-research-pa3',P4):
 rows=load(folder/'files-created.json')['files']
 for r in rows:
  p=(ROOT if folder==V1 else folder)/r['path'];assert hashes[p.relative_to(ROOT).as_posix()]==r['sha256'],str(p)
 manifests[folder.name]=len(rows)
assert load(P4/'validation/summary.json')['status']=='PASS'
prior=load(P4/'results/integrated-index.json');assert len(prior)==3240 and len({key(r) for r in prior})==3240
# Seed history: conservative numeric-literal inventory of configs, registries, source, and compact metadata.
candidates=[p for p in files if p.suffix in ('.ts','.py') or (p.suffix=='.json' and any(s in p.name.lower() for s in ('config','registry','reservation','manifest','metadata')))]
used=set(range(20261001,20261031));evidence=[]
for p in sorted(candidates):
 txt=p.read_text(encoding='utf-8-sig',errors='replace')
 if 'seed' not in txt.lower():continue
 nums={int(x) for x in re.findall(r'(?<![A-Za-z0-9])\d{4,10}(?![A-Za-z0-9])',txt)};used.update(nums)
 evidence.append(dict(path=p.relative_to(ROOT).as_posix(),sha256=hashes[p.relative_to(ROOT).as_posix()],numericLiterals=sorted(nums)))
expl=list(range(1730000001,1730000011));hold=list(range(1730001001,1730001031));fixture=[1730099001]
assert len(set(expl+hold+fixture))==41 and not (set(expl+hold+fixture)&used)
# Explicit full textual search for reserved prefixes, including normally ignored research manifests.
check=subprocess.run(['rg','-l','--pcre2','--hidden','--no-ignore',r'(?<![0-9A-Za-z_.])(?:1730000[0-9]{3}|1730001[0-9]{3}|1730099001)(?![0-9A-Za-z_.])',*folders,'-g','!docs/benchmark-results/prearrival-research-pa5/**','-g','!**/__pycache__/**'],cwd=ROOT,capture_output=True,text=True)
assert check.returncode==1,check.stdout+check.stderr
save('validation/seed-history-audit.json',dict(sources=evidence,conservativeNumericLiterals=sorted(used),reservedPrefixSearchMatches=[],limitations='Text/configuration audit covers identifiable repository seed sets; not a proof of independence of pseudo-random streams. No inaccessible external registry is claimed.'))
save('seed-registry.json',dict(version='pa5-seeds-v1',exploratory=dict(seeds=expl,status='fresh discovery'),confirmatory=dict(seeds=hold,status='reserved; no outcome generation before lock'),validation=dict(seeds=fixture,status='fixtures only, excluded from experiment'),historicalSeeds=list(range(20261001,20261031)),disjoint=True))
save('experiment-config.json',dict(version='pa5-v1',matrixCorrection='User confirmed 72 cells and Holm across 72, correcting 24-cell text while preserving run totals',policies=[A,B],intervals=list(INTERVALS),workflows=WF,profiles=PROFILES,delays=DELAYS,patients=100,rooms=10,cells=72,exploratoryRuns=1440,confirmatoryRuns=4320,primary=PRIMARY,secondary=SECONDARY,delta='B-A',primaryHolm='Separate 72-cell family per metric per stage; confirmatory inference uses only holdout',interactions=[(150,240),(240,450),(450,600),(150,600)],interactionMultiplicity='Exploratory separate 72-contrast family per primary metric and stage',percentile='nearest rank ceil(.95*n)-1; queue occupancy percentile is time-weighted',practicalRelativePercent=[1,5,10],practicalAbsoluteSeconds=[30,60,300],equivalenceTest=False,workers=4,stopping='Fixed complete matrix; stop only on integrity failure; no outcome-based stopping or exclusions'))
textfile('preregistration.md','''# PA-5 preregistration — frozen before exploratory outcomes

## Question and corrected matrix
Estimate the total within-simulator effect of excluding pre-arrival WAITING commitments from room ETA across nominal capacity regimes. Exactly existing A/B, 150/240/450/600-second deterministic arrivals, all three original DAGs, two original duration profiles, S1/S2/S3, 100 patients and ten rooms. The user explicitly corrected the contradictory 24-cell count to **72 cells** (4×3×2×3), preserving 1,440 exploratory and 4,320 confirmatory runs. All 72 cells remain in scope.

## Policy and RNG invariants
Both policies assign before check-in and retain QR, one-active-assignment, compatibility, FIFO and joint step-room selection. Only inclusion of pre-arrival counts differs. Reuse unchanged PA-4 makeArrivalInput and original simulate. Keyed patient/service duration and delay streams are materialized before events; event order cannot shift their draws. Preserve original sampling, expected work (1500/2460 seconds), and room-independent delay. Seed identifiers are disjoint repository-audited sets, not proof of perfect statistical independence. Fixtures use their own excluded seed. No holdout inputs or outcomes are generated before lock.

## Outcomes and hypotheses
Primary: mean LOS, P95 patient LOS, mean physical waiting, P95 physical waiting, mean READY-to-service. Physical waiting=start−queue entry; LOS=completion−arrival; READY waiting=start−READY. Nearest-rank percentiles. Each metric/cell tests two-sided H0:E[B−A]=0 at alpha .05. Positive duration delta favors A. Seed is the unit: 10 exploratory pairs, 30 holdout pairs per cell. No patient-level pseudoreplication. Mean LOS and mean wait identity will be checked, not counted as independent replication.

Secondary: throughput, utilization, makespan, completion P95, time-weighted pre-arrival/queue imbalance, selector disagreement, idle time, global queue maximum, mean and time-weighted P95 queue occupancy, drain time and service-level capacity/utilization. Define physical queue P95 as the smallest queue count whose cumulative positive-duration occupancy covers at least 95% of the full first-arrival-to-last-completion window. Zero occupancy is included. This is different from patient wait P95. Existing global maximum snapshot semantics remain unchanged.

## Statistics and multiplicity
Report paired means, SD of differences, relative difference versus A mean (undefined at zero denominator), t-based ordinary 95% CI with df=n−1, two-sided paired t p, win/tie/loss counts. Apply Holm separately across **72 cells for each primary metric**, separately per stage. Holdout alone is confirmatory. Exploratory results and optional pooled 40-seed estimates are explicitly non-confirmatory. No combination of stage p-values. Ordinary intervals are not simultaneous or Holm-adjusted.

Within PA-5 seeds calculate delta(240)−delta(150), delta(450)−delta(240), delta(600)−delta(450), and delta(600)−delta(150). Each primary metric has a separate exploratory 72-contrast family (18 base cells×4 contrasts), per stage. Secondary comparisons are exploratory unadjusted. No paired historical-to-fresh-seed contrast. Historical 10/30/60 data are cross-cohort descriptive context only.

## Practical interpretation
Prespecified illustrative sensitivity margins: ±1/5/10% of the cell A mean and ±30/60/300 seconds for primary durations. Report point estimate within margin and whole marginal 95% CI within margin separately. Relative margins use an estimated denominator and are not formal equivalence tests. No clinical calibration or equivalence is claimed. Report mean/tail discordance without selecting favorable metrics. A non-significant result is not equivalence.

## Stage gates, missing runs and stopping
Before exploration: archive status/hashes, historical manifests, seed audit; test all four arrival spacings and samples; independently reconstruct excluded regression fixtures. Run all exploratory cells, verify counts, events, metrics, statistics, RNG and source integrity. Then write locked-analysis-plan.md and hash it with this preregistration, configuration, seed registry, execution sources and analysis methods. Holdout runner must verify the lock before generating any holdout input/outcome. No policy, factor, outcome, multiplicity or margin changes after lock. Fundamental defects stop execution; amendments must invalidate or qualify any affected confirmatory label.

Execute a fixed number of seeds, without optional stopping. Failed runs preserve existing atomic traces and log errors; deterministic missing-only resume under identical hashes. No outcome-based exclusions. Parallel workers partition independent run identities deterministically and do not share simulation state or RNG. Fixed cohort size; no statistical early stopping.

## Capacity and mechanisms
For every service rho=expected service seconds/(2×arrival interval). Measure realized room and service utilization, queues and drain; nominal rho is not measured utilization. Homogeneous boundary is 150s; heterogeneous D boundary is 450s; all services are below nominal capacity at 600s. Finite bursts/transient queues may persist. Effects identify switching A/B within this model, not independent mediation through concentration, step order or idleness. Sequential order divergence must remain zero. Idle beside another room's queue is not automatically avoidable under binding assignments.

## Protection and reporting
Historical PA-1–PA-4, production, frontend, schemas, existing selectors/RNG/lifecycle and unrelated AI/RL work are read-only. Only a new research orchestrator/tests and PA-5 artifacts are allowed. No new algorithm, normalization, maps, training, commit or push. Reports separate historical, exploratory and confirmatory evidence, disclose practical thresholds and all 72 cells. Final gates require 5,760 experimental runs/2,880 pairs plus separately labeled excluded fixtures, complete visits/steps, verified Holm and lock integrity.
''')
save('validation/audit.json',dict(status='PASS',historicalRuns=3240,manifestsVerified=manifests,protectedFiles=len(files),seedOverlap=False,confirmedCells=72,holdoutOutcomesGenerated=0))
print('Audit and preregistration complete; 72 cells, isolated seeds',flush=True)

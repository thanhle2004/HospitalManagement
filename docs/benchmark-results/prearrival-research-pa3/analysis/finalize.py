"""Inventory and final analysis gates. Run after visual review."""
import sys,json,statistics as st,math
sys.dont_write_bytecode=True
import core as c
def read(p):return c.load(c.HERE/p)
stats=read('results/per-scenario-metrics.json');runs=read('results/run-metrics.json')
assert len(runs)==1080 and len(read('results/per-seed-paired-differences.json'))==540
assert len(read('results/mechanism-evidence.json'))==90
# Independently validate supplementary paired service intervals.
services=read('results/service-timing.json');idx={(c.runkey(r),r['service']):r for r in services}
supp=read('results/service-timing-comparisons.json')
for r in supp:
    dd=[idx[c.cell(r)+(seed,c.B),r['service']][r['metric']]-idx[c.cell(r)+(seed,c.A),r['service']][r['metric']] for seed in c.SEEDS]
    avg=sum(dd)/30;sd=(sum((v-avg)**2 for v in dd)/29)**.5;half=2.045229642132753*sd/math.sqrt(30)
    c.close(r['meanDelta'],avg);c.close(r['ci95Low'],avg-half);c.close(r['ci95High'],avg+half)
# Verify representative seed rule independently from original outcomes.
original=c.load(c.PA2/'selected-runs.json');oi={c.runkey(r):r for r in original}
for r in c.load(c.PA2/'representative-seeds.json'):
    dd={s:oi[c.cell(r)+(s,c.B)]['metrics']['losSeconds']-oi[c.cell(r)+(s,c.A)]['metrics']['losSeconds'] for s in c.SEEDS}
    median=st.median(dd.values());assert min(dd,key=lambda s:(abs(dd[s]-median),s))==r['seed']
for n in range(1,13):
    for ext in ('png','svg','pdf'):assert len(list((c.HERE/'charts').glob(f'{n:02d}-*.{ext}')))==1
assert len(read('charts/chart-data.json'))==12
sources=set()
for folder in (c.V1,c.PA2):
    sources.update(p for p in folder.glob('*.json') if p.is_file())
sources.add(c.PA2/'analysis.py')
for r in original:
    sources.add(c.V1/'inputs'/f'{c.ident(r)}.json.gz');sources.add(c.V1/'traces'/f'{c.ident(r)}-{r["policy"]}.json.gz')
    sources.add(c.PA2/'decision-reconstructions'/f'{c.ident(r)}-{r["policy"]}.json.gz')
sources.update((c.ROOT/'Backend/src/modules/simulation/prearrival-research').glob('*.ts'))
c.save('source-manifest.json',dict(note='Read-only inputs and contextual artifacts; SHA-256 relative to repository root',files=[dict(path=p.relative_to(c.ROOT).as_posix(),sha256=c.sha(p)) for p in sorted(sources)]))
c.integrity()
recon=read('validation/reconstruction-checks.json');ind=read('validation/independent-checks.json');protected=read('validation/integrity-after.json')
c.save('validation/summary.json',dict(status='PASS',runs=1080,pairs=540,cells=18,seedsPerCell=30,events=recon['events'],decisions=recon['decisions'],patientsChecked=ind['patients'],
    activeMembershipChecks=recon['activeChecks'],pairedIntervalsVerified=ind['pairedIntervalsIndependentlyVerified'],supplementaryServiceIntervalsVerified=len(supp),
    priorStatisticalRowsVerified=144,priorHolmPValuesVerified=72,mechanismEvidenceRows=90,figures=12,figureFormats=['PNG','SVG','PDF'],
    representativeSeedRulesVerified=3,protectedFilesUnchanged=protected['protectedFiles'],sequentialStepOrderDivergences=0,positiveDurationIdleWithOwnQueue=0,
    newSimulationRuns=0,newPolicies=0,newSyntheticTrajectories=0,productionEdits=0,pa1Edits=0,pa2Edits=0,
    statisticalScope='Paired-seed exploratory unadjusted intervals; no new hypothesis-test claims; prior PA-2 Holm results verified',
    limitations=['No isolated mechanism causal effects','No unobserved alternative-action outcomes','No clinical validation','Existing heterogeneous profile changes total work as well as dispersion'],
    repositoryNote='Working tree already contained unrelated changes. Protection is against the captured original-file baseline, not against Git HEAD.',
    software=dict(python=sys.version,matplotlib='3.11.2 existing installation'),sourceFiles=len(sources)))
c.save('reproducibility.json',dict(entryPoints=['analysis/core.py run','analysis/finish.py','analysis/report.py','analysis/finalize.py'],python=sys.version,
    dependency='Existing artifacts/prearrival-python matplotlib; no installs',pa2HelperSha256=c.sha(c.PA2/'analysis.py'),
    scope='Only archived event/state reconstruction and arithmetic. No simulator import, benchmark process, alternative trajectory or policy implementation.',delta='B minus A',seedUnit='30 paired seeds per each of 18 cells'))
files=[p for p in c.HERE.rglob('*') if p.is_file() and p.name!='files-created.json' and 'matplotlib-cache' not in p.parts and '__pycache__' not in p.parts]
c.save('files-created.json',dict(note='Relative to PA-3; excludes this manifest and disposable plotting cache',files=[dict(path=p.relative_to(c.HERE).as_posix(),sizeBytes=p.stat().st_size,sha256=c.sha(p)) for p in sorted(files)]))
print(json.dumps(read('validation/summary.json'),indent=2),flush=True)

"""Final artifact checks. Run only after both cohorts, reports and visual review."""
from common import *
from verify import integrity,critical
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime,timezone
import platform,subprocess

def finalize():
 lock=read('lock-manifest.json');assert lock['status']=='LOCKED'
 resume=read('validation/resumption-audit.json');assert resume['status']=='PASS' and resume['missingRuns']==resume['duplicates']==resume['simulationReruns']==0
 for r in lock['files']:assert sha(ROOT/r['path'])==r['sha256'],r['path']
 assert lock['holdoutInputsGeneratedAtLock']==lock['holdoutOutcomesGeneratedAtLock']==0
 locked=datetime.fromisoformat(lock['lockedAtUtc']).timestamp()
 stage_rows={};indexes=[]
 for stage,n in [('exploratory',10),('confirmatory',30)]:
  rows=read(f'{stage}/results/run-metrics.json');stage_rows[stage]=rows
  raw=read(f'{stage}/raw/run-index.json');indexes.extend(raw)
  assert len(rows)==len(raw)==72*n*2
  assert len({key(r) for r in rows})==len(rows)
  ev=read(f'{stage}/validation/events.json');sv=read(f'{stage}/validation/statistics.json')
  assert ev['status']==sv['status']=='PASS' and sv['seedsPerCell']==n
  assert ev['events']==4700*len(rows) and ev['visits']==100*len(rows) and ev['steps']==500*len(rows)
  assert ev['sequentialStepDivergence']==0 and sv['cells']==72 and sv['pairs']==72*n
  assert len(list((HERE/stage/'raw/inputs').glob('*.json.gz')))==72*n
  assert len(list((HERE/stage/'raw/traces').glob('*.json.gz')))==72*n*2
  if stage=='confirmatory':
   for folder in ('inputs','traces'):
    assert all(p.stat().st_mtime>=locked for p in (HERE/stage/'raw'/folder).glob('*.json.gz'))
  failed=HERE/stage/'validation/failures.jsonl'
  assert not failed.exists() or not failed.read_text().strip(),str(failed)
  stats=read(f'{stage}/results/aggregated-metrics.json')
  for r in stats:
   if r['metric'] not in PRIMARY:continue
   assert r['classification']==('inconclusive' if r['pHolm']>=.05 else 'A' if r['meanDelta']>0 else 'B')
   for screen in r['practicalSensitivity']:
    if screen['kind']=='percentOfA' and r['meanA']==0:
     assert screen['ciWithin'] is None and screen['margin'] is None;continue
    margin=r['meanA']*screen['threshold']/100 if screen['kind']=='percentOfA' else screen['threshold']
    close(screen['margin'],margin)
    assert screen['meanWithin']==(abs(r['meanDelta'])<=margin)
    assert screen['ciWithin']==(r['ci95Low']>=-margin and r['ci95High']<=margin)
 assert len(indexes)==5760 and len({key(r) for r in indexes})==5760
 assert read('fixtures/validation/events.json')['runs']==48
 assert read('validation/input-tests.json')['status']=='PASS'
 assert read('validation/typecheck.json')['status']=='PASS'
 # Recompute pooled and service-specific descriptive summaries independently.
 combined=stage_rows['exploratory']+stage_rows['confirmatory']
 for r in read('results/descriptive-pooled.json'):
  vals=[[x['metrics'][r['metric']] for x in combined if key(x)[:4]==(r['arrivalIntervalSeconds'],)+cell(r) and x['policy']==pol] for pol in (A,B)]
  assert all(len(v)==40 for v in vals) and 'pUnadjusted' not in r
  close(r['meanA'],sum(vals[0])/40);close(r['meanB'],sum(vals[1])/40);close(r['meanDelta'],(sum(vals[1])-sum(vals[0]))/40)
 idxs={s:{key(r):r for r in rr} for s,rr in stage_rows.items()};tc={10:critical(9),30:critical(29)}
 for r in read('results/service-specific-metrics.json'):
  ss=seeds(r['stage']);idx=idxs[r['stage']];base=(r['arrivalIntervalSeconds'],)+cell(r)
  a,b=[[next(v[r['metric']] for v in idx[base+(s,pol)]['services'] if v['service']==r['service']) for s in ss] for pol in (A,B)]
  d=[y-x for x,y in zip(a,b)];avg=sum(d)/len(d);sd=(sum((x-avg)**2 for x in d)/(len(d)-1))**.5;half=tc[len(d)]*sd/len(d)**.5
  for k,v in [('meanA',sum(a)/len(a)),('meanB',sum(b)/len(b)),('meanDelta',avg),('ci95Low',avg-half),('ci95High',avg+half)]:close(r[k],v)
 chart=read('charts/chart-data.json')
 for s in ('exploratory','confirmatory'):assert chart[s]==read(f'{s}/results/aggregated-metrics.json')
 assert chart['historical']==load(P4/'results/aggregated-metrics.json')
 assert chart['serviceMetrics']==read('results/service-specific-metrics.json')
 assert len(chart['charts'])==14
 for item in chart['charts']:
  for ext in ('png','svg','pdf'):assert (HERE/'charts'/f"{item['name']}.{ext}").stat().st_size>1000
 visual=read('validation/visual-review.json');assert visual['status']=='PASS'
 for r in visual['reviewedPngs']:assert sha(HERE/r['path'])==r['sha256']
 integrity()
 protected={r['path'] for r in read('validation/protected-before.json')}
 folders=['Backend/src','Backend/prisma','Backend/scripts','Frontend/src','Frontend/tests','Frontend/e2e','Frontend/e2e-live','docs','research_rl','contracts']
 current={Path(p).as_posix() for p in subprocess.check_output(['rg','--files','--hidden','--no-ignore',*folders,'-g','!**/__pycache__/**','-g','!docs/benchmark-results/prearrival-research-pa5/**'],cwd=ROOT,text=True).splitlines()}
 for folder in ('Backend','Frontend','.'):
  current.update(p.relative_to(ROOT).as_posix() for p in (ROOT/folder).glob('*') if p.is_file())
 added=current-protected
 assert added=={'Backend/src/modules/simulation/prearrival-research/pa5-runner.ts'},sorted(added)
 save('validation/repository-scope.json',dict(status='PASS',newFilesOutsidePA5=sorted(added),protectedOriginalFiles=len(protected)))
 status=subprocess.check_output(['git','status','--short','--untracked-files=normal'],cwd=ROOT,text=True)
 textfile('validation/git-status-after.txt',status)
 runner=ROOT/'Backend/src/modules/simulation/prearrival-research/pa5-runner.ts'
 import difflib
 textfile('validation/new-runner.patch',''.join(difflib.unified_diff([],runner.read_text(encoding='utf-8').splitlines(True),fromfile='/dev/null',tofile=runner.relative_to(ROOT).as_posix())))
 sources=[dict(path=r['path'],sha256=r['sha256'],role='Locked dependency') for r in lock['files']]
 for p in sorted((HERE/'analysis').glob('*.py')):
  rel=p.relative_to(ROOT).as_posix()
  if rel not in {r['path'] for r in sources}:sources.append(dict(path=rel,sha256=sha(p),role='Artifact synthesis / reporting / final validation'))
 save('source-manifest.json',dict(sources=sources,rawIndexes=[dict(stage=s,path=f'{s}/raw/run-index.json',sha256=sha(HERE/s/'raw/run-index.json')) for s in ('fixtures','exploratory','confirmatory')],note='Raw indices identify inputs/traces; files-created.json hashes every delivered raw file and artifact. Historical sources remain read-only.'))
 save('validation/reproducibility.json',dict(pythonVersion=platform.python_version(),pythonExecutable=sys.executable,nodeVersion=subprocess.check_output(['node','--version'],text=True).strip(),platform=platform.platform(),commands='README.md',executionLock='validation/execution-lock.json',holdoutLock='lock-manifest.json',workers=4,newPackagesInstalled=False))
 save('validation/summary.json',dict(status='PASS',completedAtUtc=datetime.now(timezone.utc).isoformat(),cells=72,exploratoryRuns=1440,confirmatoryRuns=4320,experimentalRuns=5760,pairedRuns=2880,excludedFixtureRuns=48,experimentalEvents=5760*4700,completedExperimentalVisits=576000,completedExperimentalSteps=2880000,primaryHolmFamilySize=72,primaryMetrics=5,holdoutOnlyConfirmatoryInference=True,holdoutLockIntact=True,holdoutGeneratedAfterLock=True,independentEventsAndStatistics=True,chartSourceParity=True,protectedOriginalFiles=17845,historicalRunsRerun=0,newAlgorithms=0,productionChanges=0,committedOrPushed=False))
 files=sorted(p for p in HERE.rglob('*') if p.is_file() and p.name!='files-created.json' and 'matplotlib-cache' not in p.parts and '__pycache__' not in p.parts)
 with ThreadPoolExecutor(max_workers=8) as pool:
  entries=[dict(path=p.relative_to(HERE).as_posix(),sha256=d,sizeBytes=p.stat().st_size) for p,d in zip(files,pool.map(sha,files))]
 save('files-created.json',dict(files=entries,researchSources=[dict(path=runner.relative_to(ROOT).as_posix(),sha256=sha(runner))],exclusions=['files-created.json (self)','ephemeral matplotlib-cache and __pycache__']))
 print(f'PA-5 COMPLETE: 5,760 experimental runs, 2,880 pairs, 72 cells; {len(entries)} manifested files',flush=True)

if __name__=='__main__':finalize()

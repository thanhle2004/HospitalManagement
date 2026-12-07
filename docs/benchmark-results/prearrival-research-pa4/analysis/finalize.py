from common import *
from concurrent.futures import ThreadPoolExecutor
import subprocess
from collections import Counter
import difflib
new=read('raw/new-runs.json');old=read('raw/historical-references.json');integrated=read('results/integrated-index.json')
assert len(new)==2160 and len(old)==1080 and len(integrated)==3240 and len({key(r) for r in integrated})==3240
assert len(list((HERE/'raw/inputs').glob('*.json.gz')))==1080 and len(list((HERE/'raw/traces').glob('*.json.gz')))==2160
assert not list((HERE/'raw/traces').glob('10s-*'))
assert not list((HERE/'raw').rglob('*.tmp'))
assert all(r['arrivalIntervalSeconds'] in (30,60) for r in new) and all(r['arrivalIntervalSeconds']==10 for r in old)
for name in ('audit','input-parity','preflight-events','event-verification','statistics-verification','typecheck','resume-verification'):
 assert read('validation/'+name+'.json')['status']=='PASS'
chart=read('charts/chart-data.json');assert chart['aggregatedMetrics']==read('results/aggregated-metrics.json') and chart['interactionContrasts']==read('results/workload-interactions.json')
assert len(chart['charts'])==16
sys.path.insert(0,str(ROOT/'artifacts/prearrival-python'))
from PIL import Image,ImageOps,ImageDraw
images=sorted((HERE/'charts').glob('*.png'));assert len(images)==16
sheet=Image.new('RGB',(2000,2400),'white');draw=ImageDraw.Draw(sheet)
for i,p in enumerate(images):
 with Image.open(p) as im:im.verify()
 with Image.open(p) as im:
  thumb=ImageOps.contain(im.convert('RGB'),(490,565));x=(i%4)*500;y=(i//4)*600;sheet.paste(thumb,(x,y+25));draw.text((x+4,y+4),p.stem,fill='black')
 for ext in ('pdf','svg'):assert p.with_suffix('.'+ext).exists()
sheet.save(HERE/'validation/chart-contact-sheet.png')
baseline=read('validation/protected-before.json');paths=[ROOT/r['path'] for r in baseline]
with ThreadPoolExecutor(max_workers=8) as pool:
 for row,digest in zip(baseline,pool.map(sha,paths)):assert digest==row['sha256'],row['path']
save('validation/integrity-after.json',dict(status='PASS',protectedOriginalFilesUnchanged=len(baseline),changedOriginalFiles=[],newResearchSources=['Backend/src/modules/simulation/prearrival-research/arrival-input.ts','Backend/src/modules/simulation/prearrival-research/pa4-runner.ts'],historicalArtifactsUnchanged=True))
lock=read('validation/execution-lock.json')
for r in lock['sources']:assert sha(ROOT/r['path'])==r['sha256']
assert sha(HERE/'experiment-config.json')==lock['configSha256']
new_sources=['Backend/src/modules/simulation/prearrival-research/arrival-input.ts','Backend/src/modules/simulation/prearrival-research/pa4-runner.ts']
textfile('validation/research-code.diff',''.join(''.join(difflib.unified_diff([], (ROOT/p).read_text(encoding='utf-8').splitlines(keepends=True),fromfile='/dev/null',tofile=p)) for p in new_sources))
textfile('validation/git-status-after.txt',subprocess.check_output(['git','status','--short'],cwd=ROOT,text=True))
sources={r['sourceTrace'] for r in integrated}|{r['sourceInput'] for r in integrated}|{r['path'] for r in lock['sources']}|{(P2/'analysis.py').relative_to(ROOT).as_posix()}
with ThreadPoolExecutor(max_workers=8) as pool:source_rows=[dict(path=p,sha256=digest) for p,digest in zip(sorted(sources),pool.map(sha,[ROOT/p for p in sorted(sources)]))]
save('source-manifest.json',dict(pathsRelativeTo='repository root',sources=source_rows,protectedHistoricalAndProductionBaseline='validation/protected-before.json'))
save('reproducibility.json',dict(python=sys.version,pythonExecutable=sys.executable,node=read('validation/execution-summary.json')['node'],matplotlib='3.11.2 pre-existing artifacts/prearrival-python',externalDependenciesAdded=[],commands='README.md',analysisMathHelperSha256=sha(P2/'analysis.py'),implementationLock='validation/execution-lock.json',seedStatus='Discovery/reused, not untouched validation',sourceCodeChanges='Two new research-only modules; zero existing source edits'))
event=read('validation/event-verification.json');stats=read('validation/statistics-verification.json')
save('validation/summary.json',dict(status='PASS',newRuns=2160,historicalRunsReused=1080,totalRuns=3240,policyPairs=1620,cells=54,pairedSeedsPerCell=30,highSimulationsExecuted=0,
 preflightRunsIncludedInNewMatrix=4,resumeGeneratedZeroNewRuns=True,eventsIndependentlyReconstructed=event['events'],visits=event['visits'],steps=event['serviceSteps'],inputParity=read('validation/input-parity.json'),statistics=stats,
 figures=16,figureFormats=['PNG','SVG','PDF'],chartSourceDataVerified=True,protectedFilesUnchanged=len(baseline),existingSourceFilesChanged=0,newResearchSourceFiles=2,productionFilesChanged=0,frontendFilesChanged=0,prismaFilesChanged=0,historicalArtifactsChanged=0,newPolicies=0,commitsOrPushes=0,
 limitations=['Previously explored seeds','All offered arrival-period loads exceed nominal capacity','Finite 100-patient full-drain windows','Heterogeneous profile has 64% more expected work','Illustrative practical margins, not clinical cutoffs','Mechanism pathways remain coupled']))
files=[p for p in HERE.rglob('*') if p.is_file() and p.name!='files-created.json' and 'matplotlib-cache' not in p.parts and '__pycache__' not in p.parts]
with ThreadPoolExecutor(max_workers=8) as pool:created=[dict(path=p.relative_to(HERE).as_posix(),sha256=digest,sizeBytes=p.stat().st_size) for p,digest in zip(sorted(files),pool.map(sha,sorted(files)))]
save('files-created.json',dict(pathsRelativeTo='PA-4 output directory except researchSources',files=created,researchSources=[r for r in lock['sources'] if r['path'].endswith(('arrival-input.ts','pa4-runner.ts'))],excludes=['this manifest','disposable matplotlib cache']))
print(json.dumps(read('validation/summary.json'),indent=2),flush=True)

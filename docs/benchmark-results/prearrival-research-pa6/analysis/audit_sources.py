from common import *
import subprocess
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime,timezone
assert not (HERE/'analysis/protected-before.json').exists(),'Never replace the initial baseline'
textfile('analysis/git-status-before.txt',subprocess.check_output(['git','status','--short','--untracked-files=normal'],cwd=ROOT,text=True))
folders=['Backend/src','Backend/prisma','Backend/scripts','Frontend/src','Frontend/tests','Frontend/e2e','Frontend/e2e-live','docs','research_rl','contracts']
paths=subprocess.check_output(['rg','--files','--hidden','--no-ignore',*folders,'-g','!**/__pycache__/**','-g','!docs/benchmark-results/prearrival-research-pa6/**'],cwd=ROOT,text=True).splitlines()
files={ROOT/p for p in paths}
for directory in ('Backend','Frontend','.'):
 files.update(p for p in (ROOT/directory).glob('*') if p.is_file())
files=sorted(files)
with ThreadPoolExecutor(max_workers=8) as pool:baseline=[dict(path=relative(p),sha256=d,sizeBytes=p.stat().st_size) for p,d in zip(files,pool.map(sha,files))]
save('analysis/protected-before.json',baseline);hashes={r['path']:r['sha256'] for r in baseline};phasecounts={};inventory=[]
for phase,folder in PHASES.items():
 manifest=load(folder/'files-created.json');checked=0
 for r in manifest['files']:
  p=(ROOT if phase==1 else folder)/r['path'];assert p.is_file(),str(p);assert hashes[relative(p)]==r['sha256'],str(p);checked+=1
 phasecounts[str(phase)]=checked
 for p in sorted(folder.rglob('*')):
  if p.is_file() and '__pycache__' not in p.parts:inventory.append(dict(phase=f'PA-{phase}',path=relative(p),sha256=hashes[relative(p)],sizeBytes=p.stat().st_size,kind='raw trace' if 'traces' in p.parts else 'input' if 'inputs' in p.parts else 'other evidence'))
lock=load(PHASES[5]/'lock-manifest.json')
for r in lock['files']:assert hashes[r['path']]==r['sha256'],r['path']
assert lock['status']=='LOCKED' and lock['holdoutInputsGeneratedAtLock']==lock['holdoutOutcomesGeneratedAtLock']==0
save('analysis/source-audit.json',dict(status='PASS',atUtc=datetime.now(timezone.utc).isoformat(),protectedFiles=len(baseline),historicalManifestFiles=phasecounts,pa5LockedFiles=len(lock['files']),newEventReplay=False,newSimulationRuns=0))
csvsave('analysis/artifact-inventory.csv',inventory)
save('source-manifest.json',dict(historicalArtifacts=inventory,implementationSources=[r for r in baseline if r['path'].startswith('Backend/src/modules/simulation/prearrival-research/') or r['path'].endswith('min-estimated-waiting-time.strategy.ts') or r['path'].endswith('benchmark-scenario.generator.ts') or r['path'].endswith('engine/rng.ts')],note='All inputs read-only. SHA-256 checks historical manifests and PA-5 lock. Full event verification is inherited, not newly replayed in PA-6.'))
print(f'Source audit PASS: {len(baseline)} protected files; historical manifest counts {phasecounts}; {len(lock["files"])} PA-5 lock hashes',flush=True)

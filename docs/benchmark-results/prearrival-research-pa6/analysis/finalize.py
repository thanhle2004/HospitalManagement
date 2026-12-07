"""Final PA-6 acceptance. Read historical evidence; write only PA-6 outputs."""
from common import *
import subprocess,re,itertools,platform
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime,timezone

def csvread(name):
 with (HERE/name).open(encoding='utf-8',newline='') as f:return list(csv.DictReader(f))
def same(a,b):
 if isinstance(a,(int,float)) and not isinstance(a,bool):close(a,b)
 else:assert a==b,(a,b)
def counts(rr):return {k:sum(r['classification']==k for r in rr) for k in ('A','B','inconclusive')}
def fmt(v):return 'undefined' if v is None else f'{v:,.2f}'
def checktable(name,expected):assert T[name]['rows']==expected,name

for name in ('source-audit','statistical-reproduction','definition-audit','pa3-interval-audit'):
 assert read(f'analysis/{name}.json')['status']=='PASS',name
R=read('analysis/unified-results.json');C=read('analysis/claims.json');T=read('analysis/report-tables.json')
P=read('analysis/practical-significance.json');CAP=read('analysis/capacity-regime-summary.json');F=read('analysis/factor-summary.json');M=read('analysis/mechanism-summary.json')
hold=[r for r in R if r['cohort']=='PA-5 holdout'];los=[r for r in hold if r['metric']=='losSeconds']
ix={(r['cohort'],r['arrivalIntervalSeconds'])+cell(r)+(r['metric'],):r for r in R};assert len(ix)==len(R)==990
raw={c:load(p) for c,p in [('historical exploratory',PHASES[4]/'results/run-metrics.json'),('PA-5 exploratory',PHASES[5]/'exploratory/results/run-metrics.json'),('PA-5 holdout',PHASES[5]/'confirmatory/results/run-metrics.json')]}
rawindex={c:{key(r):r for r in rows} for c,rows in raw.items()}
assert [len(raw[c]) for c in raw]==[3240,1440,4320]
for c,rows in raw.items():
 assert len(rawindex[c])==len(rows)
 expectedcells=set(itertools.product((10,30,60) if c=='historical exploratory' else (150,240,450,600),WF,PROFILES,DELAYS))
 assert {key(r)[:4] for r in rows}==expectedcells
 for r in rows:
  partner=rawindex[c][key(r)[:-1]+(B if r['policy']==A else A,)]
  assert r['fingerprint']==partner['fingerprint']
for r in R:
 rows=[x for x in raw[r['cohort']] if key(x)[:4]==(r['arrivalIntervalSeconds'],)+cell(r)]
 aa=[x['metrics'][r['metric']] for x in rows if x['policy']==A];bb=[x['metrics'][r['metric']] for x in rows if x['policy']==B]
 close(r['meanA'],st.mean(aa));close(r['meanB'],st.mean(bb));close(r['meanDelta'],st.mean(bb)-st.mean(aa))
 assert r['n']==len(aa)==len(bb)
 assert r['familySize']==(54 if r['cohort']=='historical exploratory' else 72)
 assert r['inference']==('confirmatory' if r['cohort']=='PA-5 holdout' else 'exploratory')
 assert r['aWins']+r['ties']+r['bWins']==r['n']
for cohort in raw:
 for metric in PRIMARY:
  family=[r for r in R if r['cohort']==cohort and r['metric']==metric];assert len(family)==family[0]['familySize']
  running=0
  for rank,r in enumerate(sorted(family,key=lambda x:x['pUnadjusted'])):
   running=max(running,(len(family)-rank)*r['pUnadjusted']);close(min(1,running),r['pHolm'])
   assert r['classification']==('inconclusive' if r['pHolm']>=.05 else 'A' if r['meanDelta']>0 else 'B')
for r in P:
 x=ix[(r['cohort'],r['arrivalIntervalSeconds'])+cell(r)+(r['metric'],)]
 margin=(None if x['meanA']==0 else x['meanA']*r['threshold']/100) if r['kind']=='percentOfA' else r['threshold']
 same(r['margin'],margin);assert r['ciWithin']==(None if margin is None else -margin<=x['ci95Low']<=x['ci95High']<=margin)
 assert r['meanWithin']==(None if margin is None else abs(x['meanDelta'])<=margin)
for r in read('analysis/primary-metrics-summary.json'):
 rr=[x for x in R if (x['cohort'],x['arrivalIntervalSeconds'],x['metric'])==(r['cohort'],r['arrivalIntervalSeconds'],r['metric'])]
 assert len(rr)==r['cells'];assert counts(rr)=={k:r[k] for k in counts(rr)}
 for name,val in [('minimumDeltaSeconds',min(x['meanDelta'] for x in rr)),('maximumDeltaSeconds',max(x['meanDelta'] for x in rr)),('descriptiveMeanDeltaSeconds',st.mean(x['meanDelta'] for x in rr))]:close(r[name],val)
for r in F:
 rr=[x for x in R if x['cohort']==r['cohort'] and x['arrivalIntervalSeconds']==r['arrivalIntervalSeconds'] and x['metric']=='losSeconds' and x[r['factor']]==r['level']]
 assert r['cells']==len(rr);assert counts(rr)=={k:r[k] for k in counts(rr)}
 for name,val in [('minDeltaSeconds',min(x['meanDelta'] for x in rr)),('maxDeltaSeconds',max(x['meanDelta'] for x in rr)),('descriptiveMeanDeltaSeconds',st.mean(x['meanDelta'] for x in rr))]:close(r[name],val)
for r in CAP:
 rr=[x for x in raw[r['cohort']] if (x['arrivalIntervalSeconds'],x['processingProfile'],x['policy'])==(r['arrivalIntervalSeconds'],r['processingProfile'],r['policy'])]
 close(r['nominalBottleneckLoad'],max(([300]*5) if r['processingProfile']=='HOMOGENEOUS' else [300,600,420,900,240])/(2*r['arrivalIntervalSeconds']))
 close(r['nominalAggregateLoad'],(1500 if r['processingProfile']=='HOMOGENEOUS' else 2460)/(10*r['arrivalIntervalSeconds']))
 for out,field in [('meanGlobalPhysicalQueue','meanPhysicalQueueLength'),('meanUtilizationPct','utilizationPct'),('meanMakespanSeconds','makespanSeconds')]:close(r[out],st.mean(x['metrics'][field] for x in rr))
 close(r['meanDrainSeconds'],st.mean(x['workload']['drainAfterLastArrivalSeconds'] for x in rr))
 close(r['meanDUtilizationPct'],st.mean(x['workload']['roomBusyFractions'][room]*100 for x in rr for room in ('ROOM_D_1','ROOM_D_2')))
for r in M:
 rr=[x for x in raw[r['cohort']] if key(x)[:4]==(r['arrivalIntervalSeconds'],)+cell(r)];aa={x['seed']:x for x in rr if x['policy']==A};bb={x['seed']:x for x in rr if x['policy']==B}
 assert len(aa)==len(bb)==r['n']
 for metric in ('commitmentImbalance','physicalQueueImbalance','stepDisagreementRate','roomOnlyDisagreementRate','totalIdleRoomSeconds','makespanSeconds'):
  a=st.mean(x['metrics'][metric] for x in aa.values());b=st.mean(x['metrics'][metric] for x in bb.values())
  close(r[metric+'MeanA'],a);close(r[metric+'MeanB'],b);close(r[metric+'Delta'],b-a)
 assert r['commitmentPositiveSeeds']==sum(bb[s]['metrics']['commitmentImbalance']>aa[s]['metrics']['commitmentImbalance'] for s in aa)
 assert r['ownQueueIdleRoomSeconds']==sum(x['metrics']['feasibleOwnQueueIdleRoomSeconds'] for x in rr)==0
 close(r['totalIdleRoomSecondsDelta'],10*r['makespanSecondsDelta'])
 if r['workflow']=='SEQUENTIAL':assert r['stepDisagreementRateMeanA']==r['stepDisagreementRateMeanB']==0

# CSV serialization is checked separately from computations.
for name in ('unified-results','primary-metrics-summary','capacity-regime-summary','practical-significance','factor-summary','mechanism-summary'):
 rows=read('analysis/'+name+'.json');csvrows=csvread('analysis/'+name+'.csv');assert len(rows)==len(csvrows)
 for r,s in zip(rows,csvrows):
  assert set(r)==set(s)
  for k,v in r.items():assert s[k]==('' if v is None else str(v)),(name,k)
u=csvread('analysis/unique-run-inventory.csv');uid={(r['arrivalIntervalSeconds'],)+cell(r)+(r['seed'],r['policy']):r for r in u};assert len(u)==len(uid)==9720
assert Counter(r['origin'] for r in u)=={'historical exploratory':3960,'fresh exploratory':1440,'independent confirmatory':4320}
assert sum('PA-2' in r['usedBy'] for r in u)==sum('PA-3' in r['usedBy'] for r in u)==1080
assert sum('PA-4' in r['usedBy'] for r in u)==3240
for k,r in uid.items():assert uid[k[:-1]+(B if k[-1]==A else A,)]['fingerprint']==r['fingerprint']
ident=csvread('analysis/fixed-work-identity.csv');assert len(ident)==4860
for r in ident:close(float(r['deltaMeanLosSeconds']),float(r['fiveTimesDeltaMeanPhysicalWaitSeconds']));close(float(r['residualSeconds']),0)
assert C['uniqueExperimentalRuns']==len(u) and C['uniquePairs']==len(ident)
assert C['comparableS1S3Runs']==sum(r['delay'] in DELAYS for r in u)==9000 and C['comparableS1S3Pairs']==4500
assert C['holdoutRuns']==len(raw['PA-5 holdout'])==2*C['holdoutPairs']==4320
assert C['exploratoryRuns']==len(raw['PA-5 exploratory'])==1440 and C['pa5Runs']==5760 and C['pa5Pairs']==2880
assert C['pa1Runs']==sum('PA-1' in r['usedBy'] for r in u)==1800
assert C['pa4NewRuns']==sum('PA-4' in r['usedBy'] and 'PA-1' not in r['usedBy'] for r in u)==2160
assert C['identityPairsChecked']==len(ident);close(C['maxIdentityResidualSeconds'],max(abs(float(r['residualSeconds'])) for r in ident))
for m in PRIMARY:assert C['holdoutPrimaryCounts'][m]==counts([r for r in hold if r['metric']==m])
for t in (150,240,450,600):assert C['holdoutMeanCountsByInterval'][str(t)]==list(counts([r for r in los if r['arrivalIntervalSeconds']==t]).values())
under=[r for r in los if regime(r)=='below nominal capacity'];boundary=[r for r in los if regime(r)=='nominal boundary']
assert C['underCapacityLosCounts']==counts(under) and C['boundaryLosCounts']==counts(boundary)
assert C['boundaryWholeCIAbove5Percent']==sum(r['ci95Low']>.05*r['meanA'] for r in boundary)==14
small=sum(-.05*r['meanA']<=r['ci95Low']<=r['ci95High']<=.05*r['meanA'] for r in los if r['arrivalIntervalSeconds']==600);assert small==C['smallMeanLos600']==16
supported=[r for r in hold if ix[('PA-5 exploratory',r['arrivalIntervalSeconds'])+cell(r)+(r['metric'],)]['classification']!='inconclusive']
assert len(supported)==C['exploratorySupported']==247
assert sum(r['classification']==ix[('PA-5 exploratory',r['arrivalIntervalSeconds'])+cell(r)+(r['metric'],)]['classification'] for r in supported)==C['holdoutReplicated']==247
assert C['holdoutMeanTailOppositeSigns']==sum(r['meanDelta']*ix[('PA-5 holdout',r['arrivalIntervalSeconds'])+cell(r)+('p95LosSeconds',)]['meanDelta']<0 for r in los)==0
for r in C['important600Cases']:assert r==ix[('PA-5 holdout',600)+cell(r)+('losSeconds',)]
assert [tuple(round(r[k],2) for k in ('meanDelta','ci95Low','ci95High','percentageDifference')) for r in C['important600Cases']]==[(596.53,566.65,626.40,10.50),(418.98,389.45,448.52,7.38)]
assert [counts([r for r in R if r['cohort']=='historical exploratory' and r['arrivalIntervalSeconds']==t and r['metric']=='losSeconds']) for t in (10,30,60)]==[dict(A=13,B=5,inconclusive=0),dict(A=18,B=0,inconclusive=0),dict(A=18,B=0,inconclusive=0)]
assert sum(r['commitmentImbalanceDelta']>1e-9 for r in M if r['cohort']=='PA-5 holdout' and regime(r)=='below nominal capacity')==30
assert sum(r['commitmentImbalanceDelta']>0 for r in M if r['cohort']=='historical exploratory' and r['arrivalIntervalSeconds']==10)==18

# Independently rebuild every displayed numerical table from audited rows.
for row,n,p,new in zip(T['inventory']['rows'],[1800,1080,1080,3240,1440,4320],[900,540,540,1620,720,2160],[1800,0,0,2160,1440,4320]):
 assert row[-3:]==[f'{n:,}',f'{p:,}',f'{new:,}']
checktable('holdout_counts',[[LABELS[m],*counts([r for r in hold if r['metric']==m]).values(),f"{min(r['meanDelta'] for r in hold if r['metric']==m):+.2f} to {max(r['meanDelta'] for r in hold if r['metric']==m):+.2f}"] for m in PRIMARY])
checktable('interval_counts',[[t,'historical exploratory' if t<=60 else 'PA-5 holdout']+['/'.join(map(str,counts([r for r in R if r['cohort']==('historical exploratory' if t<=60 else 'PA-5 holdout') and r['arrivalIntervalSeconds']==t and r['metric']==m]).values())) for m in PRIMARY] for t in INTERVALS])
rows=[]
for c in C['important600Cases']:
 for m in PRIMARY:
  r=ix[('PA-5 holdout',600)+cell(c)+(m,)];rows.append([c['workflow'].title(),LABELS[m],fmt(r['meanA']),fmt(r['meanB']),f"{r['meanDelta']:+.2f} [{r['ci95Low']:+.2f}, {r['ci95High']:+.2f}]",fmt(r['percentageDifference'])+'%',f"{r['pHolm']:.3g}",r['classification']])
checktable('important600',rows)
rows=[]
for m in PRIMARY:
 row=[LABELS[m]]
 for kind,threshold in [('percentOfA',1),('percentOfA',5),('percentOfA',10),('seconds',30),('seconds',60),('seconds',300)]:
  rr=[r for r in P if r['cohort']=='PA-5 holdout' and r['arrivalIntervalSeconds']==600 and r['metric']==m and r['kind']==kind and r['threshold']==threshold];row.append(f"{sum(r['ciWithin'] is True for r in rr)}/{sum(r['ciWithin'] is not None for r in rr)}")
 rows.append(row)
checktable('practical600',rows)
for row,t in zip(T['capacity']['rows'],INTERVALS):assert row[:3]==[t,fmt(300/(2*t)),fmt(900/(2*t))]
checktable('measured600',[[r['processingProfile'].title(),'A' if r['policy']==A else 'B',f"{r['meanGlobalPhysicalQueue']:.3f}",fmt(r['meanUtilizationPct']),fmt(r['meanDUtilizationPct']),fmt(r['meanDrainSeconds']/60)] for r in CAP if r['cohort']=='PA-5 holdout' and r['arrivalIntervalSeconds']==600])
checktable('factor600',[[r['factor'],r['level'],r['cells'],fmt(r['descriptiveMeanDeltaSeconds']),f"{r['minDeltaSeconds']:+.2f} to {r['maxDeltaSeconds']:+.2f}",f"{r['A']}/{r['B']}/{r['inconclusive']}"] for r in F if r['cohort']=='PA-5 holdout' and r['arrivalIntervalSeconds']==600])
for m in PRIMARY:
 checktable('appendix_'+m,[[f"{r['arrivalIntervalSeconds']} / {' / '.join(cell(r))}",fmt(r['meanA']),fmt(r['meanB']),fmt(r['meanDelta']),fmt(r['sdDelta']),f"[{r['ci95Low']:.2f}, {r['ci95High']:.2f}]",fmt(r['percentageDifference']),f"{r['pUnadjusted']:.4g}",f"{r['pHolm']:.4g}",f"{r['aWins']}/{r['ties']}/{r['bWins']}",r['classification']] for r in hold if r['metric']==m])
docs={p.name:p.read_text(encoding='utf-8') for p in HERE.glob('*.md')}
alltext='\n'.join(docs.values())
for name,t in T.items():
 expected='| '+' | '.join(t['headers'])+' |\n| '+' | '.join(['---']*len(t['headers']))+' |\n'+'\n'.join('| '+' | '.join(str(x) for x in row)+' |' for row in t['rows'])
 assert expected==t['markdown'] and expected in alltext,name
for name,txt in docs.items():
 assert not [c for c in txt if ord(c)<32 and c not in '\n\r\t'],name
 assert '\t' not in txt,name
 assert not re.search(r'\b(TODO|TBD|FIXME)\b',txt),name
 for dest in re.findall(r'\]\(([^)]+)\)',txt)+re.findall(r'^\[[^]]+\]:\s*(\S+)',txt,re.M):
  if not dest.startswith(('http:','https:','#')):assert (HERE/dest.split('#')[0]).exists(),(name,dest)
 for block in re.findall(r'(?:^\|.*\n)+',txt,re.M):assert any(block.rstrip()==t['markdown'] for t in T.values()),(name,'unregistered table')
chapter=docs['thesis-ready-chapter.md'];assert len(re.findall(r'^## \d+\.',chapter,re.M))==12
assert len(re.findall(r'^\*\*Table \d+\.',chapter,re.M))==8 and len(re.findall(r'^\*\*Figure \d+\.',chapter,re.M))==14
assert [int(x) for x in re.findall(r'^\*\*Figure (\d+)\.',chapter,re.M)]==list(range(1,15))
for n in range(1,11):assert re.search(r'Q'+str(n)+r'\.',docs['final-research-report.md'])
for name in ('executive-summary.md','final-research-report.md','thesis-ready-chapter.md'):
 txt=docs[name]
 for word in ('holdout','Holm','clinical','historical'):assert word.lower() in txt.lower()
 assert '596.53' in txt and '418.98' in txt and '16/18' in txt
 assert 'formal equivalence' in txt and ('causal' in txt or 'No isolated mechanism is established' in txt)

chart=read('charts/chart-data.json')
for field,path in [('unified','analysis/unified-results.json'),('factors','analysis/factor-summary.json'),('primarySummary','analysis/primary-metrics-summary.json'),('claims','analysis/claims.json'),('practical','analysis/practical-significance.json')]:assert chart[field]==read(path)
assert len(chart['figures'])==14
for f in chart['figures']:
 for ext in ('png','svg','pdf'):assert (HERE/'charts'/f"{f['name']}.{ext}").stat().st_size>1000
visual=read('analysis/visual-review.json');assert visual['status']=='PASS' and len(visual['figures'])==14
for f in visual['figures']:assert sha(HERE/f['path'])==f['sha256']

print('Tables, numerical claims, cohort families, references and chart sources PASS; checking protected hashes.',flush=True)
# Protect all original artifacts and the repository regions captured at entry.
baseline=read('analysis/protected-before.json');hashes={r['path']:r['sha256'] for r in baseline}
folders=['Backend/src','Backend/prisma','Backend/scripts','Frontend/src','Frontend/tests','Frontend/e2e','Frontend/e2e-live','docs','research_rl','contracts']
paths=subprocess.check_output(['rg','--files','--hidden','--no-ignore',*folders,'-g','!**/__pycache__/**','-g','!docs/benchmark-results/prearrival-research-pa6/**'],cwd=ROOT,text=True).splitlines()
current={relative(ROOT/p) for p in paths}
for directory in ('Backend','Frontend','.'):
 current.update(relative(p) for p in (ROOT/directory).glob('*') if p.is_file())
assert current==set(hashes),'Protected scope file additions/deletions require investigation'
with ThreadPoolExecutor(max_workers=8) as pool:after=list(pool.map(sha,[ROOT/r['path'] for r in baseline]))
assert all(d==r['sha256'] for r,d in zip(baseline,after)),'Protected file modified'
lock=load(PHASES[5]/'lock-manifest.json');assert len(lock['files'])==17
for r in lock['files']:assert sha(ROOT/r['path'])==r['sha256']
gitafter=subprocess.check_output(['git','status','--short','--untracked-files=normal'],cwd=ROOT,text=True)
gitbefore=(HERE/'analysis/git-status-before.txt').read_text(encoding='utf-8')
normalize=lambda s:[x for x in s.splitlines() if 'docs/benchmark-results/prearrival-research-pa6/' not in x]
assert normalize(gitafter)==normalize(gitbefore),'Repository status changed outside PA-6'
textfile('analysis/git-status-after.txt',gitafter)
save('analysis/protection-after.json',dict(status='PASS',protectedFiles=len(baseline),changedFiles=[],addedFilesOutsidePa6=[],removedFiles=[],pa5LockedFiles=17,repositoryStatusUnchangedOutsidePa6=True,files=[dict(path=r['path'],sha256=d,sizeBytes=(ROOT/r['path']).stat().st_size) for r,d in zip(baseline,after)]))
manifest=read('source-manifest.json')
for suffix in ('routing/repositories/visit-assignments.repository.ts','routing/engine/routing-engine.service.ts'):
 for r in baseline:
  if r['path'].endswith(suffix) and r not in manifest['implementationSources']:manifest['implementationSources'].append(r)
manifest['pa6AnalysisSources']=[dict(path=relative(p),sha256=sha(p)) for p in sorted((HERE/'analysis').glob('*.py'))]
manifest['runtime']=dict(python=platform.python_version(),platform=platform.platform())
save('source-manifest.json',manifest)
save('analysis/verification-results.json',dict(status='PASS',atUtc=datetime.now(timezone.utc).isoformat(),uniqueExperimentalRuns=9720,uniquePairs=4860,pa5ExploratoryRuns=1440,pa5HoldoutRuns=4320,pa5HoldoutPairs=2160,pa5CellsPerStage=72,primaryEstimatesReproduced=990,pa2PrimaryComparisonsReproduced=72,pa3ExploratoryIntervalsReproduced=798,confirmatoryFamilies=5,comparisonsPerConfirmatoryFamily=72,tableDefinitionsVerified=len(T),completeHoldoutAppendixRows=360,chartDataVerified=True,figuresVisuallyReviewed=14,figureFormats=['PNG','SVG','PDF'],protectedFilesUnchanged=len(baseline),pa5LockHashesMatched=17,seedDisjointness=True,duplicateRunIdentities=0,fixedWorkIdentityPairs=4860,fixedWorkIdentityExceptions=0,numericalClaimsVerified=True,localSourceReferencesVerified=True,newFullEventVerification=False,inheritedEventVerification='Audited saved PASS records and immutable traces; no new event replay',newSimulationRuns=0,productionChanges=0,historicalArtifactChanges=0,newPolicies=0,commitOrPushExecuted=False,executionScope='PA-6 analytical Python scripts, read-only source inspection and Git status; no simulator execution',resolvedPresentationIssues=['Corrected malformed equation markup before delivery','Clarified percentage-axis parentheses','Nested chapter validity subsections'],limitations=['Fixed synthetic finite-batch model','No clinical validation','Mechanisms descriptive, not identified mediation','Illustrative margins are not formal clinical equivalence']))
files=[p for p in sorted(HERE.rglob('*')) if p.is_file() and p.name!='files-created.json' and 'matplotlib-cache' not in p.parts and '__pycache__' not in p.parts]
save('files-created.json',dict(status='COMPLETE',files=[dict(path=p.relative_to(HERE).as_posix(),sha256=sha(p),sizeBytes=p.stat().st_size) for p in files],excludes=['files-created.json','ephemeral matplotlib-cache','__pycache__']))
print(f'PA-6 FINAL PASS: {len(baseline):,} protected files unchanged, 17 lock hashes, {len(T)} tables, 14 figures, 9,720 unique runs / 4,860 pairs; zero new simulations.',flush=True)

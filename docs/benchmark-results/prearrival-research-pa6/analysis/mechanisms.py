from common import *
from reproduce import paired,compare
rows=[]
for cohort,path in [('historical exploratory',PHASES[4]/'results/run-metrics.json'),('PA-5 exploratory',PHASES[5]/'exploratory/results/run-metrics.json'),('PA-5 holdout',PHASES[5]/'confirmatory/results/run-metrics.json')]:
 data=load(path);idx={key(r):r for r in data}
 for base in sorted({key(r)[:4] for r in data}):
  seeds=sorted({r['seed'] for r in data if key(r)[:4]==base});pairs=[(idx[base+(s,A)],idx[base+(s,B)]) for s in seeds]
  row=dict(cohort=cohort,arrivalIntervalSeconds=base[0],workflow=base[1],processingProfile=base[2],delay=base[3],n=len(seeds))
  for metric in ('commitmentImbalance','physicalQueueImbalance','stepDisagreementRate','roomOnlyDisagreementRate','totalIdleRoomSeconds','makespanSeconds'):
   aa=[a['metrics'][metric] for a,b in pairs];bb=[b['metrics'][metric] for a,b in pairs];row[metric+'MeanA']=st.mean(aa);row[metric+'MeanB']=st.mean(bb);row[metric+'Delta']=st.mean(b-a for a,b in zip(aa,bb))
  row['commitmentPositiveSeeds']=sum(b['metrics']['commitmentImbalance']>a['metrics']['commitmentImbalance'] for a,b in pairs)
  row['ownQueueIdleRoomSeconds']=sum(a['metrics']['feasibleOwnQueueIdleRoomSeconds']+b['metrics']['feasibleOwnQueueIdleRoomSeconds'] for a,b in pairs)
  assert row['ownQueueIdleRoomSeconds']==0;close(row['totalIdleRoomSecondsDelta'],10*row['makespanSecondsDelta'])
  if base[1]=='SEQUENTIAL':assert row['stepDisagreementRateMeanA']==row['stepDisagreementRateMeanB']==0
  row['scope']='Descriptive saved-trajectory summaries; not causal mediation';rows.append(row)
# Cross-check definitions on the overlapping PA-3 and PA-4 saved trajectories.
p3=load(PHASES[3]/'results/run-metrics.json');p4={key(r):r for r in load(PHASES[4]/'results/run-metrics.json') if r['arrivalIntervalSeconds']==10}
for r in p3:
 for m in ('commitmentImbalance','physicalQueueImbalance','stepDisagreementRate','roomOnlyDisagreementRate','totalIdleRoomSeconds'):close(r[m],p4[key(r)]['metrics'][m])
p3idx={key(r):r for r in p3};checked=0
for r in load(PHASES[3]/'results/per-scenario-metrics.json'):
 aa,bb=[[p3idx[(10,)+cell(r)+(s,pol)][r['metric']] for s in range(20261001,20261031)] for pol in (A,B)]
 compare(r,paired(aa,bb));checked+=1
save('analysis/pa3-interval-audit.json',dict(status='PASS',exploratoryUnadjustedIntervalsReproduced=checked,newEventReplay=False))
csvsave('analysis/mechanism-summary.csv',rows);save('analysis/mechanism-summary.json',rows)
save('analysis/definition-audit.json',dict(status='PASS',overlappingPa3Pa4Runs=1080,matchedMechanismFields=5,primaryDefinitionsConsistent=True,documentedDifferences=[
 'PA-1 workloadImbalanceSeconds is across-room workload SD; PA-3 onward commitmentImbalance is mean within-service absolute pre-arrival count gap. They are not combined.',
 'P95 physical waiting uses 500 service episodes; P95 patient LOS uses 100 visit durations; completion P95 uses completion timestamps. They are separate estimands.',
 'PA-2 has four primary Holm families of 18. P95 patient LOS becomes a primary endpoint in PA-4/PA-5; PA-4 families contain 54 cells and PA-5 families 72 per stage.',
 'PA-3 terminal-E quantities are defined for Partial only; PA-4 also records E timing outside Partial. PA-6 does not interpret E as a unique graph terminal outside Partial.',
 'Research FIFO and deterministic event order are model assumptions; production allows operational queue management and has transaction/eligibility rules not simulated here.',
 'The separate pre-existing research-routing benchmark enqueues immediately and uses READY-priority ordering; it is outside this synthesis and its queues are not merged with PA-series pre-arrival queues.'
],unresolvedNumericalDiscrepancies=[]))
print('Mechanism definitions and saved-summary comparisons PASS',flush=True)

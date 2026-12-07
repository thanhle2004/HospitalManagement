from common import *
def report(stage):
 stats=read(f'{stage}/results/aggregated-metrics.json');rows=read(f'{stage}/results/run-metrics.json');mech=read(f'{stage}/results/mechanisms.json');ss=seeds(stage)
 lines=[f'# PA-5 {stage} results',f'{len(rows)} runs, {len(rows)//2} pairs, 72 cells, {len(ss)} paired seeds per cell. '+('Discovery evidence only; holdout remains ungenerated until the plan lock.' if stage=='exploratory' else 'Confirmatory inference uses only the reserved holdout cohort. Ordinary paired 95% intervals are not simultaneous.'),'| Interval | Mean LOS A/B/? | P95 LOS A/B/? | Mean physical wait A/B/? | P95 physical wait A/B/? | READY-to-service A/B/? |','|---|---|---|---|---|---|']
 for t in INTERVALS:
  vals=[]
  for m in PRIMARY:
   rr=[r for r in stats if r['metric']==m and r['arrivalIntervalSeconds']==t];vals.append('/'.join(str(sum(r['classification']==x for r in rr)) for x in ('A','B','inconclusive')))
  lines.append(f'| {t}s | '+' | '.join(vals)+' |')
 lines+=['Each primary metric has its own 72-cell Holm family. ? means inconclusive, not equivalent. Positive B−A duration differences favor A.','| Cell | Δ mean LOS seconds [ordinary 95% CI] | Relative Δ/A | Holm q | Conclusion |','|---|---|---:|---:|---|']
 for r in stats:
  if r['metric']=='losSeconds':lines.append(f"| {r['arrivalIntervalSeconds']}s / {' / '.join(cell(r))} | {r['meanDelta']:+.2f} [{r['ci95Low']:+.2f}, {r['ci95High']:+.2f}] | {r['percentageDifference']:+.2f}% | {r['pHolm']:.4g} | {r['classification']} |")
 lines+=['## Capacity observations','| Profile / interval / policy | Mean global queue | Time-weighted queue P95 (mean over runs) | Mean utilization % | Mean D utilization % | Mean drain minutes |','|---|---:|---:|---:|---:|---:|']
 for p in PROFILES:
  for t in INTERVALS:
   for pol in (A,B):
    rr=[r for r in rows if r['processingProfile']==p and r['arrivalIntervalSeconds']==t and r['policy']==pol]
    lines.append(f"| {p} / {t}s / {'A' if pol==A else 'B'} | {st.mean(r['metrics']['meanPhysicalQueueLength'] for r in rr):.3f} | {st.mean(r['metrics']['queueLengthP95'] for r in rr):.2f} | {st.mean(r['metrics']['utilizationPct'] for r in rr):.2f} | {100*st.mean(next(s['busyFraction'] for s in r['services'] if s['service']=='SERVICE_D') for r in rr):.2f} | {st.mean(r['metrics']['drainSeconds'] for r in rr)/60:.2f} |")
 lines+=['These capacity rows are descriptive equal-weight averages across workflows/delays/seeds. Service-specific offered load is a demand/capacity ratio; it is not observed utilization. Finite runs can have queues below nominal capacity.','## Mechanism and practical screens']
 for t in INTERVALS:
  rr=[r for r in stats if r['arrivalIntervalSeconds']==t and r['metric']=='losSeconds'];strong=sum(next(x for x in r['practicalSensitivity'] if x['kind']=='percentOfA' and x['threshold']==5)['ciWithin'] for r in rr)
  mm=[r for r in mech if r['arrivalIntervalSeconds']==t]
  lines.append(f"At {t}s, {strong}/18 mean-LOS marginal intervals fit inside the illustrative ±5%-of-A margin. Commitment imbalance is higher under B in {sum(r['commitmentHigherBSeeds'] for r in mm)}/{18*len(ss)} pairs. This is not an equivalence test or causal mediation estimate.")
 lines+=['All recorded visits and services complete; independent event and paired-statistical checks must pass before this stage is accepted. No exploratory scenario is removed or tuned for holdout. No new routing algorithm or production change is proposed.']
 textfile(f'{stage}/executive-summary.md',('\n\n'.join(lines)+'\n').replace('|\n\n|','|\n|'))
if __name__=='__main__':report(sys.argv[1])

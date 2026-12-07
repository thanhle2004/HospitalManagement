# Proposed Phase 1–7 protocol — not execution authorization

## Matrix and fixed budget

100 visits/run; five mandatory services; two single-server rooms/service; original homogeneous/heterogeneous durations and all Independent/Sequential/Partial DAGs. Full drain; no warmup. Arrival spacings **10, 150, 450, 600 seconds** cross sustained-load and profile-specific capacity boundaries. These labels use rho_s=E[duration_s]/(2×arrival spacing), not measured utilization. Delays **S0=0, S1=Uniform(30,60), S3=Uniform(300,900) seconds**, rounded to milliseconds as PA. This is a deliberately bounded subset; S2 and mixture S4 are deferred, not silently included after outcomes.

| Arm | Matrix | Policies | Dev / holdout runs |
|---|---|---|---:|
| A historical-style immediate / READY-priority | 2 profiles×3 DAGs×4 intervals=24 cells | All five | 1,200 / 3,600 |
| A-FIFO immediate bridge | Same 24 cells | All five | 1,200 / 3,600 |
| B QR pre-arrival / commitment-aware SYSTEM | 24×3 delay regimes=72 cells | All five | 3,600 / 10,800 |
| C QR pre-arrival / SYSTEM excludes commitments | Same 72 cells | SYSTEM only | 720 / 2,160 |
| Total ceiling | 10 dev +30 holdout seeds per cell | Six distinct policy/arm runs per delayed input, plus immediate arms | **6,720 / 20,160 =26,880** |

S0 C/B and A-FIFO/B redundancy is retained as validation. A and A-FIFO have no delay factor and must not be counted as independent repeated runs across delays. No policy training, parameter search or Hybrid runs. Every baseline appears in the reports whether it wins or loses.

Qualification pilot ceiling: **12 matched pairs /24 runs**, at most 100 separately labeled small correctness fixtures, before the above experiment. Use fixtures/pilot seeds excluded from efficacy. Pilot should cover positive delays and difficult ties, not optimize outcomes. Dev and holdout each use shared seed identities across cells, with complete pre-materialized arrivals, durations, delays, DAG and room config and matching input hashes across policies. A and B share durations/arrivals; positive delays have no consumed counterpart in A.

## Splits and provenance

Before any efficacy input generation, build an explicit seed registry from PA-1–PA-6 manifests, historical raw CSV, AI configurations, training/validation logs and reservation files. Do not recursively dump all traces or inspect reserved outcomes. Reserve new disjoint dev/holdout/pilot IDs and scenario fingerprints. The registry must distinguish used, exposed, reserved and unknown. This audit proposes no numeric seed range as certified unused.

Protect at least historical 20261001–20261030; Candidate Value reserved 5002001–5002040, development 5003001–5003024 and confirmation 5004001–5004024; lookahead 5601001–5601036; heuristic confirmation reservations; PA-5 seeds (its holdout is now exposed). Never consume reservations by renaming them. Document off-repository isolation limits. Freeze exact IDs and cell mapping before outcomes; no implementation GO implies these splits are already qualified.

Hash source working contents, config, seed registry, analysis code and environment versions. Rehash after execution. Holdout runner verifies the frozen lock before generating inputs. Finish exploration and resolve defects before lock; no retuning after opening. Outcome-driven subgroup selection is prohibited. Only a fully preregistered, unchanged full matrix is confirmatory; exploratory favorable cells require a separate future protocol for targeted claims.

## Estimands and analysis

Primary durations: mean physical wait=start−successful check-in/queue entry; P95 physical wait over 500 service episodes; mean patient LOS=last completion−hospital arrival; P95 LOS over 100 visits; mean READY-to-service=start−READY over 500 episodes. Nearest-rank P95; aggregate run P95s across seeds, not pooled patient percentiles.

Secondary: completed visits/full observation hours; room busy time/window and overall busy/(10×window); per-room time-weighted and peak WAITING commitments, within-service room imbalance; physical queue areas and peaks; service-specific offered load/utilization, drain time, idle-with-commitments, assignment order and room disagreement. Preserve time units and denominator in CSV metadata. Report invariant violation counts, completion counts and valid-action checks for every run. No suppressed failed runs.

For each metric/cell, d_seed=alternative−SYSTEM, or explicitly named arm contrast. Report n, paired mean, sample SD (n−1), ordinary two-sided paired-t 95% CI, two-sided p, relative effect versus comparator (undefined at zero), win/tie/loss. Seeds are units, never patients/steps. Same seeds recur across cells: pooled inference resamples whole seed clusters with all cells/policies retained. Use 10,000 deterministic bootstrap resamples for pooled ratios and intervals; preserve bootstrap seed in the lock. Small dev n=10 is exploratory; holdout n=30 supports confirmation but does not guarantee power for small gains. Do not claim mean and LOS as independent replications under their fixed-work identity.

Proposed conservative multiplicity: per stage, one Holm family across **all five primary metrics and all registered contrasts**: four alternatives vs SYSTEM in B (4×72), four vs SYSTEM in A (4×24), B vs C SYSTEM (72), A vs A-FIFO for all five (5×24), A-FIFO vs B for all five at each delay (5×72): **936 contrasts×5=4,680 tests**. Zero-difference controls receive p=1, CI=[0,0]; inconsistent zero-variance pairs stop analysis. A-FIFO policy rankings and delay/arrival interactions are descriptive unless explicitly added to the locked family before outcomes. This new family is a proposal, not a historical HYB rule. Ordinary intervals are not simultaneous; include Holm-adjusted p-values and distinguish exploratory rankings from supported differences. Rank by each endpoint separately, show uncertainty/ties and harms; no universal scalar winner.

Use historical paired SD 10.357s only as an immediate-queue anchor. New-lifecycle variance/power are unknown. No outcome-based sample-size enlargement or optional stopping. If multiplicity makes results imprecise, report INCONCLUSIVE. Missing-only deterministic resume requires identical hashes and preserved error logs; a lifecycle defect invalidates the affected stage.

## Acceptance and exact stop gates

Read with `../hybrid-research/hyb1-budget-and-stop-gates.md`. Those gates are explicitly inferred proposals in HYB-1, not established clinical standards. Their thresholds are preserved; their HYB phase run ceilings are not authorization for this separate study.

1. **Boundary:** stop before implementation without approval. No production registration, schema/API changes, Hybrid policy, AI training, commit or push.
2. **Parity/evidence:** stop on accounting, event order, QR/FIFO/DAG, active-assignment, deterministic replay, tie-breaking, finite-metric or full-drain failure. Stop if historical-source divergence prevents the planned causal interpretation; label the archive descriptive rather than invent equivalence. No hidden futures in routing observations.
3. **Split/integrity:** stop if protected files change, hash lock fails, exogenous samples differ across policies, or independent dev/holdout cannot be established. Do not open holdout to settle a development ambiguity.
4. **Practical HYB screen, unchanged:** pooled paired mean wait change ≤−2%; pooled P95 change ≤+2%; pooled mean LOS deterioration ≤+2%. Use ratio of equal-cell-weight summed run means to SYSTEM sums, not average unstable percentages. Publish all cell harms and READY-to-service; hiding delay outside physical wait cannot establish benefit. Lower mean alone is insufficient.
5. **Confirmation, unchanged threshold:** exactly one prespecified/frozen alternative can be nominated after development; same practical/safety endpoints and seed-cluster 95% upper mean-change CI ≤+1%. Registered holdout family must support the stated benefit. Failure stops any future HYB progression. The full holdout matrix is scientifically useful only if qualification and budget gates pass; no HYB efficacy claim comes from a post-hoc cell.
6. **Tail/patient gate unresolved:** HYB-1 provides a +2% pooled P95 wait guard but no numerical P95 patient-LOS or per-cell harm tolerance. Do not invent one or borrow PA's illustrative ±5%. Report these endpoints, and **withhold a positive hybrid feasibility verdict until a reviewed patient-tail/cell harm criterion is frozen before holdout**. An explicit amendment is required; absent that, report INCONCLUSIVE even if mean gates pass.
7. **Runtime:** retain HYB suggested selection P95≤50ms, max≤100ms, fallback≤5% as screening proposals, measured separately from episode runtime. Invalid actions have zero tolerance; an invalid choice stops rather than being hidden by fallback. Freeze an operation cap before efficacy. Pure baselines should need no fallback.
8. **Budget:** qualification ≤30min CPU, ≤2GB peak RSS, ≤250MB new artifacts. Proposed efficacy ceiling ≤8 CPU-hours, ≤2GB RSS and ≤5GB compressed new artifacts (explicitly new study caps, not changes to HYB budgets). Estimate using measured pilot episode time and compressed bytes/run before starting; stop if projected totals exceed caps. Do not silently drop traces or extend caps. No statistical early stopping, no automatic deployment.
9. **Verdict:** FAIL for safety failure or clearly failed prespecified benefit/harm criteria; INCONCLUSIVE for insufficient precision, missing parity/splits or unresolved patient thresholds. Passing a five-baseline benchmark can justify only a separately approved future Conditional RR/SYSTEM study, not the feasibility or deployment of an untested hybrid. Learned-gate screening is not applicable because no learner is included.

## Cost and staging

No local simulation timing was measured in Phase 0. Reuse should reduce engineering effort; allow roughly 2–4 working days for adapters, replay, protocol lock and reporting (planning judgment). A provisional local CPU execution allowance is 1–8 hours, **not a measured prediction**. HYB's planner-inclusive 8.3s/100-patient episode gives a deliberately pessimistic 62-hour extrapolation for 26,880 runs; its 10.6ms counterfactual-branch anchor is not a comparable full episode. Neither certifies the new budget. To fit 8 CPU-hours requires mean episode+analysis cost below roughly 1.07s (less after replay/report overhead). Pilot timing and artifact size must replace these anchors. No GPU/paid compute is needed; monetary cost is unknown. Failure to fit the cap means stop and propose a reduced registered design for review before any efficacy outcomes.

## Reproduction and deliverables

Phase-0 verification command, from repository root (PowerShell; no simulation):

```powershell
$rows = Import-Csv docs/benchmark-results/final-multiseed/raw-results.csv
$d = @()
foreach ($a in ($rows | Where-Object { $_.profile -eq 'HOMOGENEOUS' -and $_.workflow -eq 'SEQUENTIAL' -and $_.algorithm -eq 'SYSTEM' })) {
  $b = @($rows | Where-Object { $_.seed -eq $a.seed -and $_.profile -eq $a.profile -and $_.workflow -eq $a.workflow -and $_.algorithm -eq 'ROUND_ROBIN' })
  if ($b.Count -ne 1 -or $b[0].scenarioId -ne $a.scenarioId) { throw 'Invalid pair' }
  $d += [double]$b[0].avgStepWaitSeconds - [double]$a.avgStepWaitSeconds
}
if ($rows.Count -ne 900 -or $d.Count -ne 30) { throw 'Invalid sample size' }
$m = ($d | Measure-Object -Average).Average
$ss = 0; foreach ($x in $d) { $ss += ($x-$m)*($x-$m) }
$sd = [math]::Sqrt($ss/($d.Count-1))
$half = 2.045229642132703*$sd/[math]::Sqrt($d.Count)
[pscustomobject]@{ n=$d.Count; mean=$m; pairedSD=$sd; low=$m-$half; high=$m+$half }
```

Existing bounded-test command to adapt **only after approval**, with new output paths and protected-manifest prerequisites checked first:

```powershell
node Backend/node_modules/jest/bin/jest.js --config Backend/jest.config.js --cacheDirectory .tmp-routing-phase0-jest --runInBand --testPathPattern='prearrival-research|benchmark|routing-engine|routing-strategy|check-in.service|doctor.service'
```

The new runner does not exist yet; no fictitious execution command or finalized seed/config hash is provided. Implementation must deliver exact validate/dev/lock/holdout/replay/report commands, environment versions, seed manifests and SHA-256 lock before execution approval. Phase 0 stores inspected-source hashes separately in `source-manifest.json`; they are working-tree provenance, not signed historical authentication.

After authorized execution, create `algorithm-comparison.csv`, `paired-statistical-analysis.md`, `figures/` (mean wait, P95 wait, LOS and rankings), `final-research-report.md`, `hybrid-feasibility-verdict.md`, plus immutable inputs, full events, per-run metrics, violations and execution logs. Do not create empty result files that imply experiments have run.

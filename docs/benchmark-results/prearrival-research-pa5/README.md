# PA-5: capacity thresholds and independent validation

Start with [executive-summary.md](executive-summary.md), then [detailed-report.md](detailed-report.md). Stage tables are in [exploratory/executive-summary.md](exploratory/executive-summary.md) and [confirmatory/executive-summary.md](confirmatory/executive-summary.md). The final acceptance record is [validation/summary.json](validation/summary.json).

The user resolved the original 24-cell inconsistency before execution: **72 cells, 1,440 exploratory runs, 4,320 holdout runs, Holm across 72 cells separately per primary metric**. The 48 validation fixtures are excluded from the 5,760 experimental runs. Historical 10/30/60-second conditions are read-only context and are never rerun here.

## Evidence and files

- `preregistration.md`, `experiment-config.json`, `seed-registry.json`: prospective design and isolated seeds.
- `locked-analysis-plan.md`, `lock-manifest.json`: post-exploratory, pre-holdout plan and dependency hashes. Zero holdout inputs/outcomes existed at the lock.
- `<stage>/raw/inputs/*.json.gz`: complete deterministic paired inputs.
- `<stage>/raw/traces/*.json.gz`: full raw events, decisions, completed records and provenance.
- `<stage>/raw/run-index.json`: complete, unique run identities and raw paths.
- `<stage>/results/run-metrics.json`: independently checked per-run metrics, room workload, service utilization and queue occupancy distributions.
- `<stage>/results/aggregated-metrics.{json,csv}`: all cell effects, SD, ordinary paired intervals, p-values, primary Holm decisions and seed win/tie/loss counts. JSON includes practical sensitivity flags.
- `<stage>/results/interaction-contrasts.{json,csv}`: paired within-PA-5 interval contrasts, labeled exploratory.
- `<stage>/results/mechanisms.json`: concentration, step divergence, queue/LOS associations and idleness checks.
- `results/`: capacity, service-specific effects, cohort agreement, practical screens and descriptive pooled results.
- `charts/`: fourteen numbered figures, each in PNG, SVG and PDF; `chart-data.json` retains exact source tables.
- `validation/`: seed-history audit, protected-file baseline, execution lock, input tests, type check, final protection/reproducibility checks and visual-review record.
- `source-manifest.json`, `files-created.json`: source provenance and output hashes. Cache files and the self-referencing manifest are excluded from its hash list.

Only `Backend/src/modules/simulation/prearrival-research/pa5-runner.ts` is added outside this PA-5 directory. It imports the unchanged simulator, input generator and selector. No package installation, algorithm addition, production edit, historical rerun, commit or push is part of PA-5.

## Environment and command setup

Commands below are PowerShell, from the repository root. They use the existing local Node modules and pre-existing Python plotting dependency directory. The recorded environment is `validation/reproducibility.json`.

```powershell
Set-Location 'D:\IU IT\Y5-S1\Thesis\HospitalManagement'
$pa5Python = 'C:\Users\Admin\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe'
$pa5 = 'docs/benchmark-results/prearrival-research-pa5'
$pa5Runner = 'Backend/src/modules/simulation/prearrival-research/pa5-runner.ts'
$pa5TsNode = 'Backend/node_modules/ts-node/dist/bin.js'
```

All Python commands use `-B` to avoid writing bytecode to historical helper directories. Analysis imports existing PA-2 math and PA-4 pure verification functions, without invoking historical output writers.

## Tests and excluded fixtures

```powershell
node Backend/node_modules/typescript/bin/tsc --noEmit --target ES2021 --module commonjs --skipLibCheck $pa5Runner
node $pa5TsNode --project Backend/tsconfig.json --transpile-only $pa5Runner test-inputs
node $pa5TsNode --project Backend/tsconfig.json --transpile-only $pa5Runner fixtures
node $pa5TsNode --project Backend/tsconfig.json --transpile-only $pa5Runner merge fixtures
& $pa5Python -B "$pa5/analysis/derive.py" fixtures
```

`test-inputs` uses only the separate validation seed and checks 72 interval/scenario input combinations. The 48 fixture runs cover four intervals, three workflows, two profiles and S3, both policies. Repeating these commands reuses validated existing traces; it does not silently overwrite them.

## Original prospective order

The completed audit and preregistration are evidence of the original execution order. **Do not rerun `audit.py` to replace the protected-file baseline, and do not overwrite or recreate the established lock.** `lock.py` deliberately refuses to run when a lock or holdout outcomes already exist. A new prospective replication needs its own output directory, fresh audited seeds, preregistration and lock; do not relabel this completed dataset as newly blinded.

After prospective audit, preregistration and fixture acceptance, the original exploratory commands were:

```powershell
0..3 | ForEach-Object {
  node $pa5TsNode --project Backend/tsconfig.json --transpile-only $pa5Runner exploratory $_ 4
  if ($LASTEXITCODE -ne 0) { throw 'Exploratory execution failed' }
}
node $pa5TsNode --project Backend/tsconfig.json --transpile-only $pa5Runner merge exploratory
& $pa5Python -B "$pa5/analysis/derive.py" exploratory
& $pa5Python -B "$pa5/analysis/analyze.py" exploratory
& $pa5Python -B "$pa5/analysis/verify.py" exploratory
& $pa5Python -B "$pa5/analysis/stage_report.py" exploratory
```

The four shard commands may be run in four separate terminals for parallel execution; the loop above is sequential and gives identical run identities. `derive.py exploratory --watch` can verify completed atomic traces while workers run. It never consumes partially written traces.

After reviewing the complete verified exploratory findings, the following command was run **once, before any holdout input generation**:

```powershell
& $pa5Python -B "$pa5/analysis/lock.py"
```

All 72 cells, original policies, factor levels, primary metrics and statistical rules were retained. The holdout runner checks every locked file before generating or reusing any holdout input or outcome.

## Holdout execution and deterministic resumption

The four original workers and the event verifier completed during the usage-limit interruption. On continuation, `analysis/resumption_audit.py` checked all saved holdout traces against their locked configuration, paired input fingerprints, unique expected identities and independently verified trace hashes. No completed simulation was regenerated. The audit record is `validation/resumption-audit.json`.

For auditing this completed interrupted execution:

```powershell
& $pa5Python -B "$pa5/analysis/resumption_audit.py"
```

That audit expects the four completed shard indexes now present in this dataset. It reports missing identities and rejects partial atomic files; it does not generate simulations or overwrite the lock. The commands below document the original worker execution and missing-only resumption interface.

```powershell
0..3 | ForEach-Object {
  node $pa5TsNode --project Backend/tsconfig.json --transpile-only $pa5Runner confirmatory $_ 4
  if ($LASTEXITCODE -ne 0) { throw 'Holdout execution failed' }
}
node $pa5TsNode --project Backend/tsconfig.json --transpile-only $pa5Runner merge confirmatory
& $pa5Python -B "$pa5/analysis/derive.py" confirmatory
& $pa5Python -B "$pa5/analysis/analyze.py" confirmatory
& $pa5Python -B "$pa5/analysis/verify.py" confirmatory
& $pa5Python -B "$pa5/analysis/stage_report.py" confirmatory
```

Again, four terminals may execute the four disjoint shards concurrently. `derive.py confirmatory --watch` supports concurrent verification. Existing inputs must match exact regenerated inputs; existing complete traces must pass their stage/policy/fingerprint/configuration checks. Missing traces alone are generated. A failed invariant stops the process and is logged. Do not exclude a seed, change a factor or clear a failure record to obtain a passing result.

The event verifier checks all raw traces on first execution and keeps hash-bound verification caches. Later runs check trace hashes before reusing those records. Independent statistical verification rechecks input parity, trace hashes, paired estimates, Student-t tails/critical values and Holm correction.

## Analysis, reports and figure regeneration

After both cohorts have passed verification:

```powershell
& $pa5Python -B "$pa5/analysis/synthesis.py"
& $pa5Python -B "$pa5/analysis/charts.py"
& $pa5Python -B "$pa5/analysis/report.py"
& $pa5Python -B "$pa5/analysis/visuals.py"
& $pa5Python -B "$pa5/analysis/verify.py" integrity
```

Review all fourteen PNGs at legible resolution before recording `validation/visual-review.json`. That record documents actual visual inspection; it must not be set to PASS automatically just because files exist. Final acceptance and manifests:

```powershell
& $pa5Python -B "$pa5/analysis/finalize.py"
```

Regenerating artifacts can change timestamps and PDF metadata, so rerun finalization after an intentional regeneration. Original source hashes and the locked primary analysis must still match. The hash manifest excludes itself and ephemeral plotting caches.

## Reading the findings correctly

Delta is B−A; positive LOS/wait deltas favor A. Confirmatory inference uses only 30 reserved holdout seeds. Exploratory uses 10 separate seeds. Each primary metric has its own 72-cell Holm family within a stage; the five endpoints are dependent. Ordinary 95% paired t intervals are not simultaneous intervals. Secondary outcomes and interval interactions remain exploratory.

Practical margins of 1/5/10% and 30/60/300 seconds are illustrative sensitivity screens, not clinically validated cutoffs or equivalence tests. A zero A mean makes relative margins unavailable; absolute margins remain defined. Pooled 40-seed summaries have no confirmatory p-values.

Nominal service load differs from realized utilization. At 600s every service is nominally below capacity, but finite-batch queues can persist. Under matched fixed work and delays, Δmean patient LOS = 5 × Δmean service-episode physical wait. READY-to-service can overlap other patient work and cannot be added as another nonoverlapping LOS component. Historical 10/30/60s comparisons are unpaired cross-cohort context.

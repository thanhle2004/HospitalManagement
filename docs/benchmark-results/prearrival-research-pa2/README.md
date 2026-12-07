# PA-2 reproduction — analysis only

All PA-2 scripts and generated outputs live in this directory. They read the original `../prearrival-research-v1` artifacts and source code; **they never import or execute the simulator, regenerate populations/events, or run a benchmark**. Policy A/B selector calculations reconstruct archived decision states only. Original files must remain byte-identical.

## Environment and commands

Executed with bundled Python 3.12.14. Statistical computation uses only the standard library. Charts reuse the existing Matplotlib 3.11.2 installation at `artifacts/prearrival-python`; no dependencies were added in PA-2. `-B` suppresses bytecode writes, and the plotting cache is contained in this directory.

From repository root, use the available Python 3.12 executable:

```powershell
$paPython = 'C:\Users\Admin\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe'
& $paPython -B docs/benchmark-results/prearrival-research-pa2/analysis.py audit
& $paPython -B docs/benchmark-results/prearrival-research-pa2/test_analysis.py
& $paPython -B docs/benchmark-results/prearrival-research-pa2/analysis.py analyze
& $paPython -B docs/benchmark-results/prearrival-research-pa2/evidence.py
& $paPython -B docs/benchmark-results/prearrival-research-pa2/render.py
& $paPython -B docs/benchmark-results/prearrival-research-pa2/test_analysis.py
& $paPython -B docs/benchmark-results/prearrival-research-pa2/validate.py
& $paPython -B docs/benchmark-results/prearrival-research-pa2/analysis.py integrity
```

These commands reproduce PA-2-owned derived outputs only. Archive this directory before an intentional reproduction if you wish to retain its delivered bytes. Do not direct outputs to PA-Research v1 or historical directories. No benchmark command belongs in this workflow. `render.py --report-only` rebuilds prose/tables without rebuilding figures.

## Source artifacts audited

Original directory: `docs/benchmark-results/prearrival-research-v1`.

- `report.md`, `audit.md`, `experiment-config.json`.
- `raw-runs.json`, `raw-runs.csv`, `paired-differences.json`, `aggregated-results.json`, `policy-behavior.json`.
- `inputs/<workflow>-<profile>-<delay>-<seed>.json.gz`.
- `traces/<workflow>-<profile>-<delay>-<seed>-<policy>.json.gz`, containing recorded events, service records and selected/shadow decisions.
- `independent-verification.json`, `reproducibility.json`, `files-created.json`, existing test/replay summaries.
- Source: `Backend/src/modules/simulation/prearrival-research/{simulator.ts,experiment.ts,verify_report.py,README.md}` and the referenced pure production selector. These are read for interpretation, never executed by PA-2.

`data-audit.json` records actual discovered filenames and original verification status. `protected-before.json` hashes existing production/research files at PA-2 start; `integrity-after.json` verifies preservation. The original delivery manifest is also checked. Source/control files outside the analysis folder are opened only for reading.

## Statistical definitions

Only S1–S3: 1,080 existing runs, 540 pairs, 18 cells × 30 paired seeds. Delta=B−A. Two-sided paired t tests use df=29; original unadjusted 95% t intervals are retained. Holm correction is applied separately within each of four primary metrics' 18-cell families. Secondary analyses and profile interactions are explicitly exploratory/unadjusted. Percent difference is 100×(meanB−meanA)/meanA; zero denominators are unavailable. Win/tie/loss uses 1e−9 tolerance. Unit tests verify p-values independently by transformed Student-t tail integration and Holm values via an independent prefix maximum formula.

## Reconstruction and units

Times in raw/representative/reconstructed decision records are milliseconds from simulation origin; metrics ending `Seconds` are seconds; chart time axes use minutes. Room idle time sums across rooms and is not elapsed hospital time. Physical queues exclude travelling and in-service patients.

At each archived ASSIGNED event, READY sets and room counts are reconstructed from preceding events. Candidate ETA and tie-break are derived without advancing time or scheduling events. Selected and shadow choices must exactly match the archived trace. Full candidate arrays are retained for representative seeds; chosen/shadow candidate counts and ETA are retained for every selected run. The choice of later patients/rooms is never applied to create a counterfactual trajectory.

Same-state comparisons use the recorded state on one trajectory; matched patient/service or patient/ordinal comparisons align clinical identities or sequence positions across different realized trajectories. They are not identical-state causal comparisons.

Representative seeds minimize distance to median paired LOS delta, ties choosing smallest seed. Focus patients use the first changed step order by patient ID, or the first A-trajectory same-state divergence if no order changes. Selection is not based on the largest effect. Candidate and idle-interval quantities are labelled derived; visit/step timestamps are recorded.

## Deliverables

- `executive-summary.md`, `detailed-report.md`, three case interpretation files and `interpretation.md`.
- `primary-comparisons.csv`, `statistical-comparisons.json`, `adjusted-p-values.json`, selected runs and paired differences.
- `derived-run-metrics.json`, `behavior-comparisons.json`, `trajectory-comparisons.json`, `case-mechanism-summaries.json`, `mechanism-analysis.json`, `tail-and-service-evidence.json`, exploratory profile interactions.
- `representative-seeds.json`, `case-*-timeline.json`, six patient-timeline CSVs, and 1,080 compressed `decision-reconstructions/` datasets (derived states, not newly generated simulation traces).
- `chart-data.json`, `case-distributions.json`, and 19 figures in PNG/SVG/PDF under `charts/`.
- Audit, tests, independent validation, integrity, software/source metadata and output manifest.

Patient/step ECDFs are descriptive; inference remains at paired-seed level. The profile contrast changes total work as well as heterogeneity. No claim of isolated mechanism causality, equivalence from nonsignificance, or production readiness follows from this phase.

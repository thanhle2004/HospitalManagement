# PA-4 workload sensitivity benchmark

Read [executive-summary.md](executive-summary.md), [detailed-report.md](detailed-report.md), [audit-and-change-impact.md](audit-and-change-impact.md), and validation/summary.json. Historical data are referenced, never rewritten. New artifacts stay in this directory; two new research-only TypeScript modules live under Backend/src/modules/simulation/prearrival-research. No existing source file is edited.

## Reproducibility

From Backend, with the existing Node dependencies:

```powershell
node node_modules/ts-node/dist/bin.js --transpile-only src/modules/simulation/prearrival-research/pa4-runner.ts test-inputs
node node_modules/typescript/bin/tsc --noEmit --target ES2021 --module commonjs --skipLibCheck src/modules/simulation/prearrival-research/arrival-input.ts src/modules/simulation/prearrival-research/pa4-runner.ts
node node_modules/ts-node/dist/bin.js --transpile-only src/modules/simulation/prearrival-research/pa4-runner.ts missing
```

`missing` only executes absent Medium/Low traces and refuses source/configuration drift. It does not rerun High. Initial preflight used `pa4-runner.ts preflight` followed by `analysis/verify_events.py preflight`; do not rerun that initial stage over a completed integrated index. The four preflight runs are included in the matrix. The initial `analysis/audit.py` is a before-execution gate, not a reporting rebuild command.

From repository root, use Python 3.12 (the existing bundled runtime was used):

```powershell
python -B docs/benchmark-results/prearrival-research-pa4/analysis/prepare.py
python -B docs/benchmark-results/prearrival-research-pa4/analysis/analyze.py
python -B docs/benchmark-results/prearrival-research-pa4/analysis/verify.py events
python -B docs/benchmark-results/prearrival-research-pa4/analysis/verify.py statistics
python -B docs/benchmark-results/prearrival-research-pa4/analysis/charts.py
python -B docs/benchmark-results/prearrival-research-pa4/analysis/report.py
python -B docs/benchmark-results/prearrival-research-pa4/analysis/finalize.py
```

`prepare` independently verifies completed trace files and can run while simulation progresses. Caches are bound to trace/input hashes. To force fresh event reconstruction, use the verifier without its optional verified-run cache in a copied PA-4 workspace; never delete historical artifacts. Analysis reads archived/new traces and caches, and never invokes simulation. Matplotlib is reused from artifacts/prearrival-python; no packages were installed. The exact runtime paths and source hashes are recorded in reproducibility.json and source-manifest.json.

## Outputs

- raw/: 2,160 new complete traces, 1,080 paired inputs, new run records and 1,080 historical references.
- results/: integrated index, metrics, 1,620 paired differences, primary Holm results, interaction contrasts and all-cell mechanism sensitivity.
- charts/: required chart categories, with five primary-metric interaction forests; PNG/SVG/PDF and exact chart data.
- validation/: input parity, preflight events, implementation lock, independent event/statistical checks, protected-file baseline and final gates.
- experiment-config.json: pre-outcome statistical families and illustrative practical thresholds.

Delta is B−A. Seed is the unit of replication. Intervals are ordinary paired 95% intervals; Holm families are explicit. No clinical equivalence or production safety claim is made.

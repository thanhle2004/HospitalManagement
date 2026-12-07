# PA-3: recorded mechanism investigation

Start with [executive-summary.md](executive-summary.md), then [detailed-report.md](detailed-report.md), [mechanism-evidence.md](mechanism-evidence.md), and [future-controlled-experiments.md](future-controlled-experiments.md). This is analysis-only: no simulator runs, new policies or production edits.

## Reproduce

From repository root, with Python 3.12 and the existing matplotlib installation in artifacts/prearrival-python:

```powershell
python -B docs/benchmark-results/prearrival-research-pa3/analysis/core.py run
python -B docs/benchmark-results/prearrival-research-pa3/analysis/finish.py
python -B docs/benchmark-results/prearrival-research-pa3/analysis/report.py
python -B docs/benchmark-results/prearrival-research-pa3/analysis/core.py integrity
python -B docs/benchmark-results/prearrival-research-pa3/analysis/finalize.py
```

These commands only read archived events and write PA-3 outputs. core.py imports pure helper definitions from unchanged PA-2 analysis.py, never its reconstruction entry point. Source hashes are retained. No new dependency installation is needed.

## Files

- data-availability.json and analysis/definitions.json: availability, estimands and classification rules.
- results/: run, room, service, paired-seed and scenario metrics; 90-row evidence matrix; exact recorded-state decision reconstructions.
- timelines/: compressed patient decompositions, room-state intervals and idle intervals for every run.
- charts/: 12 figures in PNG/SVG/PDF and source mapping.
- validation/: audit, protected file hashes, independent checks and final gates.
- source-manifest.json and files-created.json: source and generated artifact SHA-256 inventories.

Δ always means B−A; intervals are exploratory unadjusted paired-seed intervals. Read definitions before interpreting a metric as causal.

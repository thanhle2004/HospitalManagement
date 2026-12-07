# PA-6: final comparative assessment

Read the [executive summary](executive-summary.md), [final research report](final-research-report.md), or the standalone [thesis-ready chapter](thesis-ready-chapter.md). The [complete holdout appendix](primary-effect-estimates.md) retains all 360 primary cell/endpoint estimates and ordinary paired confidence intervals.

PA-6 is analysis-only. It reads completed PA-1–PA-5 artifacts and writes only this directory. No patient simulation, input generation, trajectory regeneration, new policy, production change, commit or push is permitted by these scripts.

## Sources and provenance

The phase directories `prearrival-research-v1`, `prearrival-research-pa2`, `prearrival-research-pa3`, `prearrival-research-pa4` and `prearrival-research-pa5` are immutable sources. `source-manifest.json` and `analysis/artifact-inventory.csv` enumerate their artifacts and hashes. Relevant source code is read for definitions, never executed as a simulator.

There are 9,720 unique experimental runs and 4,860 A/B pairs. The common S1–S3 evidence contains 9,000 runs; 720 PA-1 S0/S4 runs are retained only in the complete provenance inventory and accounting-identity check. PA-2/PA-3 reanalysis and PA-4's historical subset are not counted twice. PA-5's 48 fixtures are excluded. See [evidence-inventory.md](evidence-inventory.md) and `analysis/unique-run-inventory.csv`.

## Verification boundary

New PA-6 calculations independently reproduce 990 unified primary estimates, 72 PA-2 primary comparisons and 798 PA-3 unadjusted scenario intervals. They verify the fixed-work identity on 4,860 unique pairs, source overlap, paired completeness, seed disjointness, source hashes and PA-5 lock integrity. Student-t tails use transformed-density quadrature and critical values use bisection; Holm is independently sorted and recalculated.

Earlier full event-level reconstruction and exact sample-parity checks are inherited, hash-audited evidence. PA-6 does **not** claim a newly executed full event-level verification. Numerical reproduction is separate from validation of real hospital behavior.

Five holdout primary Holm families each contain 72 comparisons. Historical PA-4 families have 54 cells; PA-2 has four families of 18. Ordinary 95% intervals are not simultaneous. Historical-to-holdout contrasts are descriptive across different seed cohorts. There is no pooled confirmatory test.

## Reproduction commands

PowerShell, from the repository root:

```powershell
Set-Location 'D:\IU IT\Y5-S1\Thesis\HospitalManagement'
$pa6Python = 'C:\Users\Admin\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe'
$pa6 = 'docs/benchmark-results/prearrival-research-pa6'
```

`audit_sources.py` was executed once before synthesis to capture the initial protected-file baseline and verify all historical manifests. **Do not replace that baseline.** The script refuses to overwrite it. Its original command was:

```powershell
& $pa6Python -B "$pa6/analysis/audit_sources.py"
```

To reproduce statistical calculations and reports from the already audited saved sources:

```powershell
& $pa6Python -B "$pa6/analysis/reproduce.py"
& $pa6Python -B "$pa6/analysis/mechanisms.py"
& $pa6Python -B "$pa6/analysis/charts.py"
& $pa6Python -B "$pa6/analysis/reports.py"
& $pa6Python -B "$pa6/analysis/visual_review.py"
```

The plotting dependency already exists at `artifacts/prearrival-python`. No packages are installed. `-B` avoids bytecode writes. `visual_review.py` prepares contact sheets, not an automatic approval. Inspect all charts, then record the actual review in `analysis/visual-review.json`. Final verification and manifests:

```powershell
& $pa6Python -B "$pa6/analysis/finalize.py"
```

Regeneration can change PDF metadata and output hashes. Refresh visual review if figures change, and rerun finalization after intended regeneration. A missing or changed historical artifact must be investigated; never restore it by simulation.

## Output guide

- `analysis/unified-results.csv` and `.json`: 990 primary estimates with cohort, sample size, family size, mean A/B, paired difference, SD, CI, raw/adjusted p, relative effect and seed win/tie/loss.
- `analysis/primary-metrics-summary.csv`: counts and effect ranges by interval and cohort.
- `analysis/capacity-regime-summary.csv`: nominal load and measured queue/utilization/drain summaries.
- `analysis/practical-significance.csv`: existing 1/5/10% and 30/60/300-second screens, with undefined relative screens preserved.
- `analysis/factor-summary.csv`: descriptive workflow/profile/delay summaries, not new interaction tests.
- `analysis/mechanism-summary.csv`: saved concentration, decisions and idle-time summaries.
- `analysis/fixed-work-identity.csv`: all 4,860 pair residuals.
- `analysis/verification-results.json`: final acceptance; `analysis/git-status-before.txt` and `git-status-after.txt`: repository status.
- `charts/`: 14 numbered synthesis figures in PNG/SVG/PDF, plus exact chart-source mappings in `chart-data.json`.
- `methodology.md`, `statistical-audit.md`, `limitations.md`, `production-implications.md`: standalone supporting assessments.
- `files-created.json`: final PA-6 artifact hashes, excluding itself and ephemeral plotting caches.

## Interpretation limits

These are fixed 100-patient synthetic full-drain batches. Clinical durations, movement behavior, no-shows, emergencies and changing staff availability are not validated. The heterogeneous profile has 64% more expected work. Nominal capacity is not measured utilization. The ±5% margin is illustrative, not clinical equivalence. Mechanism associations do not isolate mediation. The evidence supports a conditional within-model assessment of accounting; it does not establish universal optimality or justify an automatic production change.

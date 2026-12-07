# Development-only research execution

Authorized scope: the fixed 6,720-run development matrix, reserved seeds 1832000001–1832000010, followed by registered analysis. No holdout inputs or outcomes, Hybrid/AI implementation, production change, commit or push. Original qualification and historical artifacts remain immutable.

## Numerical correction and lock

`numerical-requalification-report.md` documents the independently verified reference-only correction. `original-failure/`, `STOP-preflight-report.md`, `STOP-analysis-failure.json`, `preflight-stop-manifest.json` and `analyze-before-reference-correction.py.txt` preserve the earlier failed gate. Their existence is historical failure evidence, not a failed efficacy run. Development begins only after `statistics-self-check.json`, `independent-statistical-requalification.json`, `resumption-preflight.json`, `lock.json` and `freeze-evidence.json` pass.

`lock.json` captures exact source/configuration hashes, original approved protocol, seed registry and statistical self-check. `freeze-evidence.json` additionally binds the reference provenance and independent numerical qualification. The only change to existing analysis code was the two occurrences of its inaccurate reference constant. New qualification scripts add independent checks without replacing analysis formulas.

## Exact execution commands

Qualification commands are listed in `numerical-requalification-report.md`. From Backend, the one authorized execution command is:

```powershell
node -r ts-node/register src/modules/simulation/prearrival-routing-development/run.ts
```

The runner refuses an existing run ledger/index. It does not automatically rerun failed or missing jobs. Do not remove or overwrite original ledgers, traces, locks or failures to defeat this guard. Any failed correctness/provenance/resource gate stops the stage and requires review.

After successful completion, from Backend:

```powershell
node -r ts-node/register src/modules/simulation/prearrival-routing-development/verify.ts
```

This reopens every archived trace, verifies checksums and deterministic hashes, and independently reconstructs events/metrics. It invokes no simulator. From repository root, analysis and reporting commands are:

```powershell
.\.venv-ai-lab\Scripts\python.exe -B Backend/src/modules/simulation/prearrival-routing-development/analyze.py
.\.venv-ai-lab\Scripts\python.exe -B Backend/src/modules/simulation/prearrival-routing-development/report.py
```

The analysis refuses to overwrite completed analysis. For independent reproduction, use a separate authorized checkout preserving the original artifacts, source/seed/config hashes and execution semantics. These commands record reproduction procedure; they are not authorization for extra simulation or bypassing archival guards. No script supports a holdout execution flag.

## Data and interpretation

- `run-ledger.jsonl`: every attempted STARTED and completed run; failures, if any, remain explicit.
- `run-index.jsonl`, `input-manifest.json`, `traces/`: all seed/cell identities, paired input hashes, deterministic result hashes, complete compressed inputs/events/records and verification results.
- `execution-summary.json`, `control-validation.json`, `archive-verification.json`: full-drain counts, source/content protection, 1,440 zero-delay deterministic controls and complete saved-event replay.
- `primary-hypotheses.json/.csv`: H1–H3 paired seed-domain means/SDs/intervals, three-test Holm correction, simultaneous intervals, 10,000 fixed-seed bootstrap and leave-one-seed sensitivity.
- `algorithm-comparison.csv`: every algorithm/arm/cell/metric, with ordinary seed-level mean intervals and sample SD.
- `exploratory-paired-comparisons.csv`: paired effects/SDs/ordinary intervals for policy and lifecycle/accounting contrasts. These have no confirmatory multiplicity-controlled claim.
- `algorithm-rankings.csv`, `figures/`: endpoint-specific descriptive rankings, uncertainty and mean/tail figures. Ties remain ties.
- `safety-screens.csv`: all 365 transformed patient/cell constraints for each of four alternatives. Development nomination uses registered point screens; simultaneous bounds are shown separately and remain confirmation prerequisites.
- `patient-harm-exploratory.csv`, `congestion-diagnostics.csv`: paired patient/step harm distributions and event-derived congestion. C is compared with B SYSTEM; other alternatives are compared with SYSTEM in their own arm.
- `nomination.json`: unchanged RR-before-SQ rule, full reasons for pass/failure. RANDOM/Least Utilised cannot be nominated from exploratory outcomes.
- `development-report.md`, `holdout-recommendation.md`, `final-manifest.json`: final interpretation, explicit stop disposition and sealed source/output/resource evidence.

Physical wait starts at successful check-in/physical queue entry, not READY. P95 patient LOS is a patient percentile, distinct from step wait P95. Throughput and utilization use full first-arrival-to-last-completion windows. Pre-arrival is room assignment before successful room check-in, not assignment before hospital arrival. All patients complete five mandatory services with fixed paired service/delay samples. Heterogeneous workloads contain 64% more expected total work.

## Resource and authorization boundary

The cumulative caps are 8 CPU-hours, 2GiB process peak RSS and 5GiB newly stored research artifacts. Execution is serial. Runtime guards include measured qualification CPU plus a conservative 600-second allowance for earlier unmetered work and reserve report-generation resources. Actual preflight/verification/analysis/report CPU is retained separately and conservatively totalled on delivery. The development process stops before projected overruns; no resource extension or seed expansion is permitted.

Any positive development screen can only support a separately approved, newly locked independent holdout. No nomination means stop before holdout under the approved protocol. A favorable primary mean, descriptive subgroup or algorithm ranking cannot override the fixed safety screens.

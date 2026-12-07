# Development stopped at the numerical preflight gate

Date: 2026-11-02. **STOP — no efficacy execution.** Development runs: **0/6,720**. Holdout inputs generated: **0**. Holdout outcomes generated or inspected: **0**.

The user explicitly required stopping on a correctness, provenance or resource gate failure. The new analysis implementation failed a statistical self-check before the development source/config lock was created. No simulator was invoked in this phase. No hypothesis, domain, seed role, metric, safety margin or nomination priority was changed. No production/schema/API/qualified research artifact was edited; no Hybrid, AI training, commit or push occurred.

## Failure

Command, from repository root:

```powershell
.\.venv-ai-lab\Scripts\python.exe -B Backend/src/modules/simulation/prearrival-routing-development/analyze.py --self-check
```

Assertion: the two-sided Student-t tail for nine degrees of freedom at the supplied reference critical value `2.2621571627409915` must differ from `.05` by less than `1e-12`.

Observed:

| Quantity | Value |
|---|---:|
| Continued-fraction tail at supplied reference | 0.050000000004675624 |
| Independent transformed-density quadrature tail | 0.050000000004675665 |
| Absolute difference from .05 | 4.67562e-12 |
| Assertion tolerance | 1e-12 |
| Implemented inverse-tail critical value | 2.2621571627982036 |

The two independent tail calculations agree to about 4e-17. This points to insufficient precision in the supplied critical-value reference for the chosen assertion, rather than a demonstrated disagreement between the tail implementations. This diagnosis is not a passed qualification: the assertion remains failed. No tolerance or reference has been silently changed. `STOP-analysis-failure.json` preserves the original failure.

## Implementation status

New isolated development-only runner, immutable-lock preparation, resource guards, independent saved-trace verifier, H1–H3 analysis, all-cell exploratory summaries, 365-constraint safety screens and RR-before-SQ nomination/report code were prepared in `Backend/src/modules/simulation/prearrival-routing-development/`. They are **unqualified/unlocked and were not used for efficacy**. Their completion and numerical validation must not be inferred from the presence of source files.

The isolated TypeScript type-check passed:

```powershell
Set-Location Backend
node node_modules/typescript/bin/tsc -p src/modules/simulation/prearrival-routing-development/tsconfig.json
```

There is no `lock.json`, `run-ledger.jsonl`, `run-index.jsonl`, development trace directory or efficacy analysis result. The reserved development/holdout split remains unchanged. No algorithm rankings, effect sizes or holdout recommendation can be estimated from this preflight failure.

## Recommendation and permission boundary

**NO-GO for execution until the numerical self-check is corrected and fully requalified.** Proposed next action: independently establish an adequately precise reference value, correct that reference (without changing the inference specification or loosening its accuracy requirement), complete the remaining statistical self-checks, then freeze the source/config lock before any development outcome generation.

Execution was stopped because the user's authorization explicitly said: “If a correctness, provenance or resource gate fails, stop and report the failure.” Approval to correct/requalify and resume is required before continuing. Holdout remains separately blocked regardless.

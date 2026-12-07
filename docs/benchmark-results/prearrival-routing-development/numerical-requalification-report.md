# Numerical reference correction and independent requalification

Date: 2026-11-02. **PASS before any development outcome generation.** The original failed self-check, original source bytes, stop report and original hashes are preserved. The original failure was not removed or relabeled as a pass.

## Reference verification and exact correction

The Student-t df=9 critical value for two-sided alpha=.05 is

`2.2621571627982055426077696379432161685734999099598320014163169114314775015501961`.

It was independently calculated with mpmath 1.3.0 at 80 decimal digits by solving the regularized incomplete-beta tail. Direct high-precision integration of the [NIST Student-t density](https://www.itl.nist.gov/div898/handbook/eda/section3/eda3664.htm) from that critical value to infinity independently yields a two-sided probability of .05, agreeing within 1e-70. [mpmath's quadrature documentation](https://mpmath.org/doc/current/calculus/integration.html) describes the arbitrary-precision integration used here. This is an independently computed high-precision numerical reference, not a rounded t-table entry.

Only two occurrences of the same inaccurate reference constant in `analyze.py` changed: `2.2621571627409915` → `2.2621571627982055`. The original tail assertion's **1e-12 absolute tolerance is unchanged**. Statistical formulas, inference, primary hypotheses, domains, seed roles, safety limits and nomination rule are unchanged. Exact byte comparison checks that replacing those two strings is the entire change to the existing analysis source. Previously prepared development sources other than that analysis file retain their original hashes. New independent qualification/gating scripts add checks; they do not replace the registered analysis.

The old reference has true two-sided tail approximately `.0500000000046757285744`, explaining the failed assertion. Correcting the reference removes this discrepancy without loosening numerical accuracy.

## Requalification

- Original failed check and complete original statistical suite: PASS.
- **152 independent checks:** PASS, including tails at df=1/2/5/9/29/99; quantiles at central, conventional, three-primary Bonferroni, 365-constraint Bonferroni and 1e-6 probability levels; paired confidence intervals; sample SD; within-seed domain aggregation; exact-decimal Holm correction; simultaneous bounds; constant/zero variance and zero denominator handling.
- Independent tail comparisons use absolute tolerance 1e-12. Additional quantile comparisons use max(1e-12 absolute, 1e-12 relative), declared in the independent test source before running it; this does not change the original failed assertion's absolute tolerance. Large Cauchy quantiles can have absolute floating error above 1e-12 while meeting the declared relative-accuracy check. Full values/errors/tolerances are retained, rather than claiming uniform absolute error below 1e-12.
- Type-checking of all new development TypeScript: PASS.
- All 24 saved qualification traces independently reconstructed, 12 deterministic/zero-delay paired comparisons matched, 12,000 completed service records: PASS. No new simulation was needed.
- Protected working contents: **32,316 original files plus 51 qualification-delivery entries**, zero hash changes. Original failure artifact hash preserved.

`reference-correction.json` records original/corrected hashes. `numerical-reference-provenance.json` records documentation, versions and SHA-256 hashes of 87 mpmath source files. `independent-statistical-requalification.json` contains all 152 results and high-precision references. `resumption-preflight.json` binds statistical evidence hashes and replay/protection results. `freeze-evidence.json` binds these to the development source/config lock when freezing completes.

## Commands actually used

From repository root:

```powershell
.\.venv-ai-lab\Scripts\python.exe -B Backend/src/modules/simulation/prearrival-routing-development/analyze.py --self-check
.\.venv-ai-lab\Scripts\python.exe -B Backend/src/modules/simulation/prearrival-routing-development/requalify.py
```

From Backend:

```powershell
node node_modules/typescript/bin/tsc -p src/modules/simulation/prearrival-routing-development/tsconfig.json
node -r ts-node/register src/modules/simulation/prearrival-routing-development/preflight.ts
node -r ts-node/register src/modules/simulation/prearrival-routing-development/freeze.ts
```

This pass permits conditional resumption of the previously approved development matrix only after the lock succeeds. It does not authorize holdout input generation or execution. Any subsequent correctness, provenance or resource failure still requires STOP without automatic repair.

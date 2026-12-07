# PA-5 locked confirmatory analysis plan

The verified exploratory matrix is complete: 1,440 runs, 720 pairs, 72 cells, 10 fresh paired seeds per cell. All original model and sample parity checks passed. The preregistered experiment remains valid; no factor, outcome, policy, statistical family or practical threshold is changed. All 72 cells remain in scope, regardless of exploratory results.

Execute exactly 4,320 holdout runs using the 30 reserved confirmatory seeds. All holdout input/outcome generation must start after this lock. No exploratory observations are pooled into confirmatory tests. For each of five primary metrics, apply Holm across 72 holdout cells. Ordinary paired 95% t intervals use n=30 and df=29; exploratory n=10 intervals use df=9. Relative and absolute practical sensitivity margins remain the preregistered illustrative values, with no equivalence claim. Four within-seed interval contrasts per base cell remain exploratory, with a separate 72-contrast Holm family per metric. Historical comparisons remain unpaired cross-cohort context.

Fixed sample size; no outcome-based exclusions or stopping. Resume only missing traces under unchanged hashes. Any fundamental defect or required method change stops execution and requires an explicit amendment; a false confirmatory label must not be retained. No new algorithm or production change is permitted.

This plan inherits every definition and gate in preregistration.md and experiment-config.json. Exploratory findings are summarized in exploratory/executive-summary.md; they guide interpretation only, not selection or tuning. The lock manifest binds the plan, configuration, seeds, simulation dependencies, independent verification and statistical analysis sources.

# Revised preregistration proposal — requires review before efficacy

Date: 2026-11-01. No development or holdout efficacy run has been executed. This revision replaces the Phase-0 proposed 4,680-test efficacy family. Qualification samples are excluded from every efficacy estimate. The hypotheses and proposed margins below were chosen from the research questions and historical evidence, not pilot efficacy rankings. No pilot ranking or policy-improvement analysis was performed.

## Design retained

100 visits; five mandatory services; two single-server rooms/service; homogeneous/heterogeneous profiles; Independent/Sequential/Partial DAGs; arrival intervals 10/150/450/600s; S0/S1/S3 delays. S1 uniform 30–60s; S3 uniform 300–900s; S0 zero. One active assignment per visit, early WAITING commitment, successful QR, physical FIFO, and stable deterministic serialization in both delayed arms. Full drain, nearest-rank P95, keyed common exogenous inputs. Profile effects mix heterogeneity and 64% more expected work.

| Arm | Cells | Policies | Runs: 10 development +30 independent holdout seeds |
|---|---:|---|---:|
| A_READY: immediate, READY-priority | 24 | Five | 4,800 |
| A_FIFO: immediate, FIFO bridge | 24 | Five | 4,800 |
| B_PREARRIVAL: QR, commitments in SYSTEM ETA | 72 | Five | 14,400 |
| C_NO_COMMITMENTS: same QR lifecycle, omit P from SYSTEM ETA | 72 | SYSTEM only | 2,880 |
| Total | | | **26,880** |

Development ceiling 6,720 runs; holdout ceiling 20,160. Holdout remains blocked. The qualification executable has no efficacy stage. A future efficacy orchestrator needs separate approval and a frozen source/config/statistics lock.

## Three primary hypotheses, not thousands of interchangeable tests

Each seed is crossed with the fixed cells of its domain. Average the signed cell differences within each seed first, yielding 10 independent development units or 30 independent holdout units. Use equal cell weights. Do not treat cells, patients, episodes or repeated seeds as independent replicates.

| Hypothesis | Prespecified domain | Primary endpoint and signed effect | Question |
|---|---|---|---|
| H1 | B; heterogeneous; Independent/Partial; all four intervals; S1/S3: 16 cells | SQ−SYSTEM mean physical wait, seconds; positive favors SYSTEM | Does production SYSTEM retain its historical advantage where heterogeneous READY choices exist? |
| H2 | B; homogeneous Sequential; all four intervals; S1/S3: 8 cells | SYSTEM−RR mean physical wait, seconds; positive favors RR | Does the historical RR counterexample survive positive check-in delays? |
| H3 | All profiles/DAGs/intervals; S1/S3: 48 cells | C−B mean READY-to-service, seconds; positive favors commitment accounting | Does including commitments improve time from eligibility, including pre-check-in and scheduling deferral? |

For each primary, test two-sided H0: E[seed-domain mean difference]=0. Report effect direction, mean, sample paired SD, paired-t p and ordinary 95% CI. Apply **Holm at familywise alpha .05 across exactly three primary tests**, separately by stage. Also give conservative simultaneous 98.3333% Bonferroni intervals for the three effects. Only independent holdout is confirmatory. A favorable sign alone, or an unadjusted CI, is insufficient. Preserve denominator definitions and zero differences. Degenerate zero variance is handled analytically (all zero: p=1/CI=0; nonzero constant: deterministic observed contrast explicitly flagged, no fabricated t statistic).

Use paired seed-cluster bootstrap sensitivity (10,000 fixed-seed resamples retaining all cells within each seed) and show distribution/leave-one-seed sensitivity. Paired-t inference assumes an adequate seed-level approximation; major disagreement, extreme influence or unstable intervals requires INCONCLUSIVE rather than switching to whichever method wins. For ratio effect sizes, use ratio of sums across fixed cells, not average cell percentages. Undefined zero denominators remain undefined. No pooling development with holdout.

Why these three: H1 targets the historical SYSTEM/SQ setting where there was routing freedom; Sequential is a useful descriptive negative control. H2 directly tests the strongest archived RR finding. H3 uses an outcome that does not hide pre-check-in time; it is an accounting mechanism comparison, not a candidate replacement recommendation. No independent primary LOS test duplicates mean wait's fixed-work identity. C omits commitments only as an isolated experimental intervention, not as a deployment proposal.

All per-cell algorithm rankings, other algorithm contrasts (including RANDOM and Least Utilised), immediate-arm results, lifecycle contrasts, delay/load interactions, concentration, service-level outcomes, individual-patient harm distributions and all additional endpoints are **exploratory**. Report their uncertainty without confirmatory significance claims. No post-hoc cells become a new confirmatory population. A/A_FIFO/S0 bridge equality remains a deterministic validation requirement, not an efficacy hypothesis. Primary aggregation does not eliminate cell-level safety assessment below.

## Patient-tail and cell-harm proposals — new review items

These are proposed synthetic-research tolerances, **not existing HYB-1 rules, clinical acceptability limits or an authorization to deploy**. Their purpose is to prevent pooling from hiding concentrated harm. Existing HYB-1 pooled mean wait −2%, P95 wait +2%, mean LOS +2%, and confirmation upper mean-change CI +1% remain unchanged. PA's illustrative ±5% equivalence screens are not adopted as rules.

Proposed additional **pooled P95 Patient LOS** requirement: increase at most **2% AND at most 60 seconds**, with an upper confidence bound satisfying each limit. This constrains both relative and absolute tail harm. These are two constraints, not a choice of the more favorable one.

Proposed maximum **per-cell** increases relative to that cell's SYSTEM mean:

| Endpoint | Allowed increase (relative plus absolute allowance) |
|---|---|
| Mean physical wait | 2% +30s |
| P95 physical wait | 5% +60s |
| Mean patient LOS | 2% +60s |
| P95 patient LOS | 5% +120s |
| Mean READY-to-service | 2% +60s |

“5% +120s” means allowance = .05×SYSTEM cell mean +120s, explicitly additive. It does not mean 5%, 120s, or their maximum. The additive floors keep near-zero low-load baselines interpretable. Relative limits bound scale-dependent harm; 30/60/120s are deliberately visible synthetic time allowances (one tenth/one fifth/two fifths of the 300s homogeneous service mean), chosen for review rather than from observed policy effects. They require operational/clinical calibration for any later real-world claim. Zero-baseline comparisons use the absolute allowance without invented percentages.

Evaluate safety using transformed paired outcomes D_seed=Y_alt−(1+m)Y_SYSTEM−a. Require an upper confidence bound on E[D] ≤0. This directly tests the stated relative-plus-absolute limit without treating an estimated reference mean as fixed. Each of the 72 B cells must satisfy all five cell limits. Never replace cell safety with a pooled mean or a win-count.

Add the unchanged pooled P95-wait ≤+2% and pooled mean-LOS ≤+2%, both proposed pooled P95-LOS limits (2% and 60s), and proposed pooled READY-to-service ≤2%+60s. This makes **365 prespecified safety constraints**: 72×5+5. For the one frozen nominee, use simultaneous one-sided Bonferroni upper paired-t bounds at alpha .05/365 across these constraints. Each pooled transformed contrast first averages fixed cells within seed. This conservative intersection gate retains uncertainty; if a bound fails, qualification for further hybrid work fails or remains inconclusive. No safety margin is enlarged after seeing data. Report point limits separately from simultaneous uncertainty.

The 365 safety bounds are not replacements for Holm's three efficacy hypotheses. They serve a different purpose: affirmative benefit and acceptable harm must both be established. Their conservatism can block advancement even with favorable means; that is intentional. Guarded bootstrap sensitivity does not replace failed prespecified bounds. No claim of safety for every individual patient follows from cell-mean/P95 constraints; report matched-patient harm fractions and maxima descriptively.

## Nomination, lock and stopping sequence

1. Obtain explicit review of hypotheses, domains, tolerances and resource caps **before development efficacy**. Current deliverable is qualification only.
2. Freeze code, exact seed registry, cell mapping, metrics, source/input fingerprints and analysis specification. Development can explore the full grid but cannot redefine these primary domains.
3. Keep SYSTEM in every comparison. Any lifecycle, QR/FIFO/DAG, invalid-action, completeness, input pairing or protected-content violation stops the stage. No hidden-future inputs, accounting edits or outcome-driven exclusions.
4. For potential future policy research, only RR or SQ may be nominated under this primary protocol. Select at most one using a prespecified RR-then-SQ priority if both meet development screening; selection and rule must be locked before development. A scientific H1 benefit for SYSTEM is not evidence favoring SQ. RANDOM or Least Utilised exploratory wins would require a new protocol and fresh confirmation pool.
5. Nomination requires pooled mean physical wait ≤−2%, P95 physical wait ≤+2%, mean LOS ≤+2%, zero violations and all proposed patient/cell point limits. Use all 72 B cells for pooled screening; a favorable primary subgroup alone cannot pass this broad screen. No nomination means STOP before holdout under the inherited advancement gates. Any different purely descriptive holdout purpose needs explicit amendment before execution.
6. Before opening holdout, freeze one nominee and all analysis. Require its relevant favorable primary result after Holm plus the unchanged practical gates, scenario-cluster 95% upper mean-change CI ≤+1%, and all 365 simultaneous safety bounds. Do not change subgroups, seeds, metrics or thresholds. A failed/inconclusive safety bound blocks a positive feasibility recommendation. Primary H3 is not nomination evidence for C.
7. Full design caps: 8 CPU-hours, 2GiB RSS, 5GiB compressed artifacts, fixed run counts and deterministic missing-only resume under unchanged hashes. Select timing screen P95≤50ms/max≤100ms; zero invalid actions and zero fallbacks for these five baselines. Preserve every failed attempt. Stop before a projected cap overrun; no automatic extension.
8. Even success supports only consideration of a separately authorized Conditional RR/SYSTEM study. No untested Hybrid is implemented or certified. No production changes, training, commit or push.

## Seed registry and independence

`seed-registry.json` reserves fixtures 1831000001–1831000010, pilot 1831100001–1831100012, development 1832000001–1832000010, holdout 1833000001–1833000030. Roles are pairwise disjoint. Shared seed identities across cells require clustering by seed, not cell. Each efficacy role crosses the full matrix; rows are not independent patient samples.

`seed-audit.json` records screened paths/hashes and conservative historical numeric-token exclusions. It scans protected filenames plus source/reports and configuration/seed/reservation metadata, without opening reserved outcome payloads. No candidate seed collision was detected. Existing historical/AI reservations are preserved. Numeric-token screening cannot prove the absence of seeds computed by arbitrary programs or used outside the repository; this limit must remain in final reports. Holdout inputs, fingerprints of generated holdout workloads, and outcomes do not yet exist. Only role IDs and static cell definitions are reserved.

# Future controlled experiments — proposal only

No experiment in this document has been implemented or executed. Existing PA-1/PA-2/PA-3 data are discovery evidence, not independent validation of a new policy.

## First experiment: isolate accounting under fixed eligible-step priority

The smallest-risk, highest-information first intervention is a deterministic priority over currently READY steps, held identical as a rule in both arms, with room selection differing only in inclusion versus exclusion of active pre-arrival assignments. Preserve the runtime DAG, immediate assignment, QR check-in, physical FIFO queues, one active assignment per patient, compatibility masks, tie rules, service samples and travel samples. This tests the commitment-awareness effect when step-selection feedback is constrained. It does not hold the entire state or realized step sequence fixed: earlier completions can change the READY set.

Hypothesis: including commitments reduces room concentration and physical waiting under this common step rule. A workflow interaction would show whether the benefit depends on DAG constraints. Compare the effect with the existing global joint selector to estimate an accounting-by-step-rule interaction, not a mediation percentage.

## Staged factorial design

Stage 1 is a 2×2 design: accounting included/excluded × existing global joint ETA selection/fixed READY-step priority. Conceptual A and B are the existing policies; conceptual C comprises both fixed-step accounting arms. A global selector selects a step using its best eligible room score and then that room. The fixed-step arm first chooses a valid READY step by a published deterministic priority and then applies the assigned room accounting rule. Specify all ties before collecting outcomes.

Stage 2 adds conceptual D, a fixed compatible-room rule keyed by service and patient, crossed with alternative step scoring. The rule must return a compatible room for the currently selected service. Never copy a room ID from an arm that selected a different service. A deterministic balanced patient/service mapping is feasible in this static room model; a keyed random mapping is another separate intervention. Fixing the room rule is not fixing queue states. Decide whether step scoring uses the mapped room or the minimum score over compatible rooms, and treat these as distinct estimands; do not silently mix them.

Block each comparison by the three actual DAGs. Include homogeneous and heterogeneous durations with equal total expected patient work: scale the current heterogeneous vector by 1500/2460 to sum to 1500 seconds. Retain the original 2460-second profile as a separate workload-level factor. This separates dispersion from the current 64% workload increase. Add prespecified low, medium and high arrival intensity by scaling interarrival times while retaining the same visit count; choose levels from a fresh pilot to cover unsaturated and saturated capacity. Retain S1–S3 travel-delay blocks. Stage the study rather than immediately crossing every factor in an underpowered grid.

## Required future implementation and measurements

An isolated research harness would need explicit composable step and room selectors, eligibility masks, deterministic tie tests, and assertions against invalid assignments. Production services need no change for this research. Log the full READY set, every eligible step-room ETA component, chosen action, tie resolution, service/room availability, assignment lifecycle and why an idle room cannot accept a patient. Retain exogenous keyed service/travel samples and uncapped events. Record patient arrival cohort, service ordering, merge unlocks, physical waiting, completion distribution and startup/internal/drain idleness. Instrumentation must be demonstrated not to alter original A/B results before new arms are studied.

## Estimands, thresholds and analysis plan

Primary patient outcome: paired-seed mean LOS difference, also expressed as a ratio to the reference arm. Primary mechanism outcome for Stage 1: time-weighted compatible-room pre-arrival imbalance. Safety/performance guardrails: P95 physical wait, mean READY-to-service, completion P95, makespan, and arrival-quartile mean LOS. Throughput is derived from completion count/window and is not independent corroboration of makespan. Report total-work identities explicitly.

Provisional research decision thresholds, requiring domain review before registration: at least 5% mean LOS reduction; no more than 5% worsening in P95 physical wait, READY-to-service, makespan, or any arrival-quartile mean LOS. These are research thresholds, not clinically validated safety limits. Require paired confidence bounds to satisfy the benefit and noninferiority margins, not merely nonsignificant harm tests. Require zero invalid actions, missing patients, violated dependencies or lifecycle errors.

Seeds are the replication units. Generate a new named seed namespace, disjoint from 20261001–20261030, and pair all arms using patient/service keyed exogenous inputs. Policy-dependent event order must never shift random-number consumption. Use a fresh pilot, excluded from confirmatory analysis, to estimate paired variance and interaction variance; choose the confirmatory sample size for at least 90% power at the registered practical margin after multiplicity adjustment. Thirty historical seeds do not establish adequate interaction power. No pilot or power simulation is performed in PA-3.

Register the primary accounting contrast and accounting×step-rule interaction before the confirmatory phase. Use Holm adjustment over all primary contrast/block hypotheses in the locked family; use a separate declared family for guardrail noninferiority claims. Label secondary distributions and mechanism associations exploratory. Analyze factorial contrasts at seed level with block interactions, and publish all blocks. If model assumptions are questionable, prespecify a paired randomization or bootstrap sensitivity analysis using seeds, not patients.

## Holdout, validity and production gate

Lock policies, thresholds, seeds and analysis before an untouched confirmatory holdout. Tune only on new pilot/development data, never on holdout or by choosing favorable historical cells. Validate separately under arrival bursts, heterogeneous travel, room outages, capacity differences and service-duration misspecification after the main estimand is resolved. These are future robustness tests, not current results.

Threats include altered tie rules, invalid fixed-room actions, unequal total work, policy-dependent randomness, endogenous READY sets, fixed 100-patient drain effects, post-selection of seeds, multiple testing, finite synthetic workloads and unmodeled clinical priorities. An interaction cannot automatically be interpreted as an isolated causal mediation effect.

Consider a production proposal only after reproducible confirmatory benefit, all prespecified guardrails, external operational calibration, clinical and engineering review, prospective shadow evaluation and a monitored reversible deployment plan. PA-3 alone does not justify a production routing change.

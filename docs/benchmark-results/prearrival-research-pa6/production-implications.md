# Production implications: evidence assessment only

The inspected production workload repository counts WAITING and CHECKED_IN assignments as waiting workload, then adds IN_PROGRESS. Thus A corresponds to its present accounting semantics. Retaining that accounting as the current default is supported provisionally by the verified within-model evidence: the reserved holdout does not demonstrate a Holm-supported benefit for B on any primary endpoint. This is an evidence assessment, not an instruction to deploy or alter the system. [PROD][S5]

Removal is not supported by the complete record. Historical B-favoring cases must remain visible, but they come from explored highly loaded conditions; they do not override the fresh holdout evidence in the extended capacity range. Conversely, the holdout does not prove A universally optimal, clinically superior, or superior in every individual seed or patient. No production change is justified solely by these synthetic comparisons.

Before operational deployment decisions, the relevant evidence would include observed arrival processes, service-time distributions by service and staffing state, assignment-to-check-in delays by route, no-show/cancellation/failed-scan frequencies, priority and emergency rules, room availability, queue-management practices, and patient-level outcome distributions. Operational and clinical stakeholders would need to define meaningful and acceptable effect margins and evaluate representative prospective behavior under governance. These are requirements for interpreting applicability, not additional PA-6 experiments or a proposed replacement policy. No feature flag, switch, policy or production code is added.

The study establishes that pre-arrival workload accounting is consequential even when the routing selector is unchanged. A explicitly represents already committed work that B omits, and the intervention can alter step order, room allocation, queue waiting and LOS. Historical high-load exceptions show that the effect is context-dependent; the fresh holdout nonetheless provides consistent evidence for retaining accounting across the tested extended capacity range. Policy B has not demonstrated a Holm-supported benefit on any primary holdout endpoint.

The advantage often contracts as arrivals spread out, but meaningful model effects remain in selected long-delay heterogeneous conditions below nominal capacity. This supports retaining the current accounting semantics provisionally, not claiming universal optimality or real-world clinical superiority. The contribution is a provenance-aware, paired A/B evaluation across workflow, workload and delay conditions, with a locked independent seed cohort, explicit capacity interpretation and a verified fixed-work identity. The principal remaining uncertainty is transportability to operational hospital conditions and the separate causal contribution of the coupled routing mechanisms.

The sources are repository research artifacts, not external clinical literature. [S1] documents the initial experiment; [S1D] is its original run index; [S2] contains the PA-2 statistical reanalysis; [S3] contains PA-3 mechanism intervals; [S4] supplies the historical arrival-sensitivity estimates; and [S5] supplies the independent holdout estimates. The preregistration [S5P], locked manifest [S5L], implementation [CODE], generator [GEN] and production workload repository [PROD] establish definitions and provenance. PA-6 reproduction is recorded in [AUDIT]. Full source hashes appear in `source-manifest.json`.

[S1]: ../prearrival-research-v1/report.md
[S1D]: ../prearrival-research-v1/raw-runs.json
[S2]: ../prearrival-research-pa2/statistical-comparisons.json
[S3]: ../prearrival-research-pa3/results/per-scenario-metrics.json
[S4]: ../prearrival-research-pa4/results/aggregated-metrics.json
[S5]: ../prearrival-research-pa5/confirmatory/results/aggregated-metrics.json
[S5P]: ../prearrival-research-pa5/preregistration.md
[S5L]: ../prearrival-research-pa5/lock-manifest.json
[CODE]: ../../../Backend/src/modules/simulation/prearrival-research/simulator.ts
[GEN]: ../../../Backend/src/modules/simulation/benchmark/benchmark-scenario.generator.ts
[PROD]: ../../../Backend/src/modules/routing/repositories/visit-assignments.repository.ts
[AUDIT]: analysis/statistical-reproduction.json


# Phase AI-4A — Routing Improvement Opportunity Analysis

## Verdict

**OPPORTUNITY SUPPORTED.** The simulator contains real joint step-and-room decisions whose effects propagate through physical queues, service completion, DAG readiness, and later routing opportunities. Existing paired full-policy evidence also contains a narrow counterexample to SYSTEM mean-wait optimality: Round Robin improves homogeneous Sequential mean waiting by 46.02 seconds, with a paired 95% interval of 42.15–49.89 seconds in Round Robin's favor.

This verdict means that an exploitable routing opportunity exists under at least one current simulator condition. It does **not** mean that Candidate-Aware PPO, or any learning policy, has outperformed SYSTEM. No new model was trained, no frozen PPO evaluation was run, and no single-action causal counterfactual was executed.

## Evidence boundaries

The conclusions are separated as follows:

- **Theoretical:** queue balancing and workflow ordering can create long-horizon tradeoffs.
- **Mechanism verified in code:** the selected joint action changes a real room queue and can alter completion order, DAG unlocks, later congestion, LOS, utilization, and later decisions.
- **Observational/fixed-state:** good checkpoints generally score low-wait candidates higher; poor checkpoints can invert that relationship.
- **Paired full-policy:** frozen benchmark policies share the same materialized workload; Round Robin beats SYSTEM mean wait in homogeneous Sequential, while SYSTEM wins or ties most other comparisons.
- **Verified one-action causal evidence:** absent. A replay fork is feasible but was not implemented in this phase.

## A. Simulator decision lifecycle

The authoritative lifecycle is implemented by `ResearchEpisodeController` over a fully materialized `BenchmarkScenario`.

1. **Scenario generation.** Patients arrive every 10,000 ms. For every patient-service tuple, actual duration is seeded and materialized once from 80–120% of its service expectation. Standard scenarios have five services and two capacity-one rooms per service.
2. **Arrival.** `ARRIVED` creates all patient step states as LOCKED. `unlock` marks dependency-satisfied steps READY.
3. **Decision selection.** `findDecision` scans patients in scenario order and chooses the first patient with at least one READY step and no QUEUED/IN_SERVICE step.
4. **Candidate enumeration.** Valid actions are the stable Cartesian projection of READY steps and compatible rooms, ordered by step display order/id and room sort order/id. Rooms must match the service, be available, have positive capacity, and not exceed capacity in service.
5. **Assignment.** A joint `(visitStepId, roomId)` action immediately appends the patient to the physical room queue, records `queuedAtMs = now`, assigns a sequence number, changes the step to QUEUED, and emits `QUEUED`.
6. **Queue processing.** When there is no immediately pending decision, idle rooms sort queues by step `readyAtMs`, then assignment sequence. The head enters service. The metric wait starts at QUEUED and stops here at `SERVICE_STARTED`.
7. **Service completion.** The pre-materialized patient-service duration determines `endsAtMs`. Completion updates busy time, marks the step COMPLETED, unlocks dependents, and may complete the patient.
8. **Event advancement.** The controller advances to the earlier of the next arrival or active-service completion. There is no simulator randomness after scenario materialization.
9. **Termination.** The episode ends only when every patient completes every workflow step and no arrival/completion remains.

There is no pre-arrival assignment. There is pre-service assignment: an action puts an arrived patient into a physical room queue immediately. Queue capacity is not bounded; the exposed capacity controls occupancy arithmetic and eligibility, while the standard controller reports every room available with capacity one.

![Verified decision influence](../research_rl/artifacts/routing-opportunity-v1/decision-influence.svg)

### Meaningful policy freedom

- **Sequential:** one READY service at a time, normally leaving room choice only. Room assignment still changes realized queue order and workload.
- **Independent:** up to five READY steps and their rooms. Because a patient may have only one active assignment, step choice determines which service completes before that patient's next routing decision.
- **Partial:** A/B are initially READY; C and D unlock from separate branches; E waits for both. Step choice can change branch and join timing.

The action directly affects immediate estimated wait, room queue membership, future congestion, utilization, service completion order, downstream readiness, LOS, and subsequent action sets. It does not change arrivals, materialized durations, DAG definitions, or metric semantics.

The detailed verified dependency table is in `simulator-dependencies.csv`.

## B. Reward and advantage audit

For transition `k`, the controller accumulates:

`queueAreaMs = Σ_event_intervals Σ_rooms queueLength(room) × ΔtimeMs`

and returns:

`reward_k = -queueAreaMs / 1000`.

Only patients physically waiting in `RoomState.queue` contribute. Active service, READY-but-unassigned time, and other LOS components do not. The last action receives all remaining queue-area cost through termination; there is no terminal bonus or truncation reward.

For a completed episode, integrating queue occupancy equals the sum of individual `SERVICE_STARTED − QUEUED` waits. Therefore raw undiscounted episode reward is exactly negative total benchmark waiting seconds. With the standard fixed 500 completed steps, minimizing total and average wait has the same ordering.

The PPO optimization target is nevertheless not identical to the reported metric:

- `gamma = 0.99` discounts by **decision transition**, not elapsed simulated time.
- MaskablePPO's default GAE λ is 0.95; nonterminal rollout boundaries bootstrap from the critic, while true terminal states bootstrap to zero.
- Advantages are normalized within minibatches.
- A3 normalization divides reward by the running sample standard deviation of the discounted online return trace; it does not subtract a mean or clip.
- Multiple assignments can occur at the same virtual time. Those transitions often receive zero immediate reward even though their queue placement matters later.

Historical A3 data show raw rewards from 0 to −85,743, mean −2,873.8 and SD 4,262.7. After normalization, mean was −0.0294 and SD 0.0774. Signals are dense once queues form but are delayed, variable-duration, and attributable to a sequence of actions. Historical artifacts do not preserve per-action causal advantages, so none were reconstructed.

The machine-readable derivation is in `reward-metric-audit.json`.

## C. Observation sufficiency

Schema v2 has eight global and twelve per-candidate features. Every feature is available at decision time; materialized actual service durations and raw identifiers are deliberately excluded. The complete inventory, source, scale, update timing, and leakage assessment is in `observation-feature-inventory.csv`.

The AI receives all substantive inputs used by SYSTEM: expected duration, current in-service/waiting counts, a derived estimated wait, step order, validity, availability, and capacity. Exact room sort order is not a candidate feature, although stable catalog order plus deterministic argmax implicitly reproduces lowest-index tie preference when scores tie.

For long-horizon decisions, v2 omits:

- active service residual time;
- room queue order and queued-job composition;
- exact direct/dependent graph structure beyond dependency completion fraction;
- other patients' workflow progress;
- future arrival schedule or remaining patient count, even though benchmark arrivals are deterministic and observable by design;
- explicit downstream service congestion joined to the current step;
- materialized actual durations, correctly omitted because they are future hidden information.

Thus v2 is sufficient to approximate SYSTEM's current greedy score, but not a Markov-complete description of the controller state for long-horizon optimization. Whether each missing item is necessary is untested.

## D. Candidate-score diagnostics

The artifact-only analysis produced 107,672 valid-candidate rows from the 7,200 AI-3D.1 states and the fixed 60-state AI-3D.2 probe. No stochastic action was sampled and caller RNG state was unchanged.

| Source/checkpoint | Stratum | Score correlation with −wait | Unique-min selection | Min-set probability |
|---|---|---:|---:|---:|
| AI-3D.1 410001 | Good | +0.696 | 92.5% | 69.4% |
| AI-3D.1 410002 | Good | +0.454 | 81.6% | 62.5% |
| AI-3D.1 410003 | Poor | −0.007 | 50.5% | 67.5% |
| AI-3D.1 410004 | Poor | +0.298 | 65.8% | 68.0% |
| AI-3D.2 Control L2 | Good | +0.798 | 94.1% | 71.1% |
| AI-3D.2 Control L5 | Good | +0.675 | 88.2% | 71.2% |
| AI-3D.2 Control L1 | Poor | +0.024 | 58.8% | 63.1% |
| AI-3D.2 Control L4 | Poor | **−0.693** | **0.0%** | 61.6% |

Spearman values are state-level correlations averaged over states where ranks vary. Workflow-, profile-, and candidate-count strata are exported separately. The L4 extreme result reproduced exactly: 0 of 17 unique-minimum states selected the minimum. Its negative correlation shows actor-score inversion on these fixed observations, not a causal explanation of why training produced it.

![Candidate score alignment](../research_rl/artifacts/routing-opportunity-v1/candidate-score-alignment.svg)

## E. Opportunity mechanisms

| Mechanism | Supported by current simulator? | Opportunity assessment |
|---|---|---|
| Independent step ordering | Yes | A patient choosing one service defers all its other READY steps until completion. An alternative can trade immediate wait against when demand reaches later services. |
| Partial branch ordering | Yes | Choosing A versus B affects C/D unlock timing and the join at E. Current observation lacks an explicit downstream graph representation. |
| Heterogeneous durations | Yes | Expected durations affect SYSTEM and actual durations differ by patient. Duration awareness demonstrably matters versus Shortest Queue, but no alternative reliably beats SYSTEM in heterogeneous scenarios. |
| Uneven/dynamic availability | Limited | Research variants change room counts; standard rooms remain available with capacity one. Dynamic failure/staff availability is absent. |
| Temporary congestion | Yes | Actions change real queue membership, order, and later room idleness. Residual active time and queue composition are hidden from v2. |
| Joint step-room interaction | Yes | The valid action is genuinely joint; step and room effects are coupled. Existing evidence does not separately identify their causal contributions. |

Potential improvements in mean wait can worsen P95, LOS, throughput, or utilization. The frozen benchmark demonstrates this explicitly: in homogeneous Independent, Least Utilised has worse mean wait than SYSTEM but a better mean P95.

## F. Counterfactual feasibility

A broad snapshot/restore facility does not exist. The controller keeps private mutable patient maps, room queues and active jobs, event and metric arrays, sequence counters, pending decision state, and termination state.

A narrow research-only replay fork is feasible without cloning hidden state:

1. Reuse one fully materialized `BenchmarkScenario`.
2. Replay an identical validated action prefix in two fresh controllers.
3. Assert exact observation, mask, pending decision, and event-prefix equality before branching.
4. Change exactly one valid joint action.
5. Continue both branches with a fixed deterministic policy such as SYSTEM.
6. Compare the existing metrics.

Required parity tests must show that an unchanged replay branch produces byte-equivalent event and metric traces. Random continuation would additionally require explicit policy RNG state. This plan was not implemented; no counterfactual claims are made.

## G. Existing baseline evidence

The existing 900-run frozen benchmark was inspected, not rerun.

- SYSTEM and Shortest Queue are exactly equal across every homogeneous workflow and heterogeneous Sequential.
- In heterogeneous Independent and Partial, SYSTEM improves mean wait over Shortest Queue by 23.89s and 30.41s, and P95 by 2,065.43s and 1,824.50s.
- SYSTEM beats Round Robin mean wait in Independent and Partial for both profiles.
- Round Robin beats SYSTEM homogeneous Sequential mean wait by 46.02s with a paired interval excluding zero, while its P95 is slightly worse.
- In heterogeneous Sequential, the SYSTEM/Round Robin mean difference is small and its interval crosses zero.

This proves routing sensitivity and refutes universal SYSTEM mean-wait optimality under current assumptions. It does not prove a learning policy is superior or isolate a long-horizon action effect.

## H. Hypothesis evidence matrix

| Hypothesis | Classification | Basis |
|---|---|---|
| H1 Greedy minimum-wait can be long-horizon suboptimal | PARTIALLY SUPPORTED | Paired Round Robin result supplies policy-level counterevidence to universal SYSTEM optimality; no one-action causal fork. |
| H2 Step ordering creates opportunity beyond room choice | PARTIALLY SUPPORTED | Multiple READY steps and completion-triggered DAG unlocks are verified; effect not isolated from room choice. |
| H3 Heterogeneous durations create exploitable tradeoffs | PARTIALLY SUPPORTED | SYSTEM-vs-Shortest Queue proves duration-aware tradeoffs matter; beyond-SYSTEM improvement is unproven. |
| H4 Reward and evaluation are misaligned | PARTIALLY SUPPORTED | Raw undiscounted reward exactly matches total physical waiting, but decision discounting/GAE/normalization and LOS differ. |
| H5 Schema v2 omits decision-relevant information | PARTIALLY SUPPORTED | Several controller-state elements are omitted; their necessity is not causally tested. |
| H6 Weak/noisy signal primarily causes instability | INCONCLUSIVE | Signal weaknesses and early bifurcation coexist, but no causal isolation establishes primacy. |
| H7 Scores are systematically workload-misaligned | NOT SUPPORTED | Good models align strongly; severe inversion is confined to poor checkpoints. |
| H8 Simulator lacks meaningful tradeoffs | NOT SUPPORTED | Verified joint/DAG mechanisms and paired baseline differences demonstrate real tradeoffs. |

## Recommended Phase AI-4B direction

Do not begin with new PPO training. The highest-value next step is the narrow replay-fork evaluator described above, implemented only in the research layer. Predefine non-frozen diagnostic scenarios and branch states, compare SYSTEM's action against each alternative with SYSTEM continuation, and require exact no-change replay parity before accepting any causal results.

If verified counterfactuals show repeatable positive action advantages, a later phase can decide whether schema changes or a supervised/value-target diagnostic are justified. If they do not, further RL optimization is unlikely to be informative under the present simulator.

## Outputs

Artifacts are under `research_rl/artifacts/routing-opportunity-v1/`:

- `candidate-scores.csv`
- `candidate-score-diagnostics.json`
- `candidate-score-summary.csv`
- `candidate-score-by-workflow.csv`
- `candidate-score-by-profile.csv`
- `candidate-score-by-candidate-count.csv`
- `observation-feature-inventory.csv`
- `simulator-dependencies.csv`
- `reward-metric-audit.json`
- `opportunity-mechanisms.csv`
- `counterfactual-feasibility.json`
- `existing-baseline-evidence.json`
- `hypothesis-evidence.json`
- `decision-influence.svg`
- `candidate-score-alignment.svg`

## Isolation confirmation

Phase AI-4A added only research analysis code, research artifacts, and this document. It did not modify production routing, SYSTEM semantics, benchmark algorithms, Prisma, workflow behavior, arrival or duration generation, queues, events, metrics, rewards, normalization, observation schema v2, or Candidate-Aware PPO. It performed no training, no deployment, no frozen PPO evaluation, and no Phase AI-4B implementation.

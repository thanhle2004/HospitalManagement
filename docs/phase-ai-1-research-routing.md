# Phase AI-1 — Research Routing Interface

Date: 2026-10-12

## Architecture audit

There are two deliberately separate simulation paths.

1. The production-backed simulator is orchestrated by `SimulationOrchestratorService` and uses `SimulationEngine`, its virtual clock/event scheduler, production services, Prisma/MySQL, and the real visit, assignment, check-in, doctor, and routing lifecycle. It is an integration and concurrency regression harness.
2. The standalone benchmark is `benchmark-scenario.generator.ts` plus `benchmark-runner.ts`. It materializes logical patients, workflow steps, rooms, arrivals, and hidden actual durations in memory. It advances virtual time to the next arrival or completion and never writes production records.

Production `RoutingEngineService` reads READY visit steps, filters routing-eligible ACTIVE rooms by room type (and simulation lease when applicable), projects workload counts, and delegates the global candidate set to the registry's default `MinEstimatedWaitingTimeStrategy`. It transactionally claims one step and creates the assignment/token. That service, its default, and its transaction behavior are unchanged.

Workflow readiness is dependency-based. Production creates initially READY nodes with the shared graph utility; later completion unlocks dependants. The benchmark mirrors the same meaning with `LOCKED → READY`, requiring every dependency to be `COMPLETED`. It additionally preserves its established rule that a patient may have at most one QUEUED or IN_SERVICE step.

In the benchmark, a room is compatible only with its service. Room capacity is one active service; a busy room may still accept queued work. Queues start waiting at `QUEUED`, order by `readyAtMs` then insertion sequence, and start only when the room is idle. Actual durations are deterministic per seed/patient/service and remain hidden from routing.

The event lifecycle is `ARRIVED → STEP_READY → QUEUED → SERVICE_STARTED → SERVICE_COMPLETED`, ending in `PATIENT_COMPLETED`; completion can unlock more steps before the next routing pass. Metrics retain their existing definitions: queue-entry-to-start step waits, arrival-to-completion LOS, finite-run throughput, time-weighted room utilization, and completed patient count.

The frozen experiment remains two profiles, three workflows, five algorithms, 100 patients, and 30 paired seeds. Existing unit, API, experiment, engine, actor, metrics, and production routing tests remain the regression boundary.

## Research contract and decision flow

The isolated `research-routing` folder defines:

- `RoutingObservation`: decision time, patient, current step/dependency state, expected process times, and current room availability/capacity/workload only.
- `RoutingAction`: a joint stable `(visitStepId, roomId)` choice.
- `ValidActionSet`: canonical step-display-order/id then room-sort-order/id ordering.
- `ResearchRoutingPolicy`: an extensible decision interface suitable for a later PPO implementation.
- `RoutingDecisionResult`: selected action plus policy and reason metadata.

`enumerateValidActions` is a pure projection of the benchmark's existing constraints. The benchmark constructs the observation from current state, enumerates actions, and optionally invokes a research policy. It does not expose materialized service durations, future completion times, RNG state, or future arrivals.

`SystemCompatibilityPolicy` converts only valid actions to the existing production `RoutingCandidate` shape and calls `MinEstimatedWaitingTimeStrategy.select`. It does not copy the estimated-wait comparator or tie-break implementation. The normal five-algorithm benchmark path remains the legacy path; the adapter path is an additional research-only entry point.

## Scope confirmation

No production routing files, Prisma schema/migrations, workflow services, timing model, queue ordering, duration generation, metrics, benchmark algorithms, or experiment definition were changed. Phase AI-1 adds no RL environment, learning loop, PPO dependency, executable PPO algorithm, or training code.

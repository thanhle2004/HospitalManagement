# Phase AI-2 — Reinforcement Learning Environment

Date: 2026-10-12

## Audit and extraction

The standalone benchmark advanced to the minimum next arrival or room completion, processed all completions before arrivals at that timestamp, routed patients in scenario order, and only then started idle rooms. Queue order was `readyAtMs` followed by insertion sequence. Completion unlocked dependency-satisfied steps and the run ended when every patient completed. Metrics were accumulated independently of the capped event trace.

The smallest safe external-control change was extracting that state machine into `ResearchEpisodeController`. The legacy runner now drives the same controller with the existing five strategies. External policies pause before each routing assignment; multiple decisions at one timestamp remain ordered by scenario patient order and all are collected before idle rooms start. This retains legacy lifecycle and metric behavior without a Python simulator.

## Episode API

The research-only controller provides `reset`, `getObservation`, `getValidActions`, `step`, `isTerminated`, `getEpisodeMetrics`, and `close`. Invalid joint actions and action indices throw explicit errors. A READY patient with no valid room is reported as a deadlock. There is no fallback to SYSTEM.

## Observation schema v1

The numeric vector contains:

- simulation time in seconds;
- up to 32 step rows: presence mask, display order, status code, READY flag, dependency count, expected seconds, stable strategy ID;
- up to 128 room rows: presence mask, sort order, availability, capacity, in-service count, waiting count, estimated workload seconds, expected seconds.

Rows are deterministically ordered and zero padded. The fixed vector length is 1,249. Exceeding a bound fails explicitly. Actual materialized durations, future arrivals, completion timestamps, and RNG state are absent.

## Action schema and masking

The episode catalog contains every scenario-compatible `(visitStepId, roomId)` pair in stable step then room order. The current mask marks only actions returned by Phase AI-1 enumeration. The fixed Gymnasium action space is `Discrete(4096)`; scenario catalogs above that size fail instead of truncating. Indices outside the catalog or masked actions are rejected.

## Reward

The initial reward is waiting-time based:

```text
reward = - waitingTimeScale × Σ(queueLength(room) × elapsedMs)
waitingTimeScale = 1 / 1000
```

This is the exact accumulated queued-patient time between decision boundaries. Same-timestamp transitions have zero elapsed waiting reward. Terminal advancement includes waiting through the final completion. A queued patient is counted once per elapsed interval, matching queue-entry-to-service-start semantics. Invalid actions are rejected before mutation; configurable invalid/deadlock penalties are available to higher-level callers but protocol errors are not silently converted into transitions.

## Python bridge

`research_rl/hospital_routing_env.py` is a Gymnasium environment using a newline-delimited JSON request/response subprocess protocol. TypeScript remains authoritative. The bridge supports deterministic reset, step, masks, termination/truncation fields, startup, timeout, propagated errors, and cleanup. Protocol responses use stdout; diagnostics use stderr.

Dependencies are `gymnasium>=1.0,<2` and `numpy>=1.26,<3`. No PPO, neural-network, or training dependency is included.

## Boundaries and limitations

The encoder bounds are deliberately explicit and exceed the frozen benchmark dimensions, but larger future scenarios require a schema revision. Reward currently optimizes aggregate queue waiting only and has no fairness or terminal bonus. `truncated` remains false because the authoritative benchmark has no step/time limit. This phase provides an environment, not training or model code.

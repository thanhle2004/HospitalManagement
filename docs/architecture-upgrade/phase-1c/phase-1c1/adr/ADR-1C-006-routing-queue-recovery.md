# ADR-1C-006 — RoutingQueue Recovery

Date: 2026-11-30.

## Context

Workflow transactions already persist READY work; generic route errors and retry exhaustion handling are incomplete. Completion can reject after commit.

## Problem

Translate the approved outcome into an explicit implementable policy without changing protected behavior or treating a proposal as deployed code.

## Approved business requirement

**BUSINESS REQUIREMENT APPROVED:** Use existing RoutingQueue for durable restart recovery and prevent routing suspended/terminal Visits.

## Considered options

Current behavior; outbox; bounded queue recovery with explicit operator reset. Completion A current rejection/B expanded payload/C same payload plus authoritative read.

## Recommended technical decision

**TECHNICAL DESIGN PROPOSED:** Reuse atomic work; central Visit-wide due/exhaustion gate preserves all-READY selector; version-checked failure bookkeeping; explicit scoped reset. Recommend completion option C after approval.

## Rationale

Avoids duplicate infrastructure and false rollback inference while treating next routing as critical durable work.

## Consequences

Conservative exhaustion blocks healthy siblings until recovery; queue state is observable, no eventual assignment promise without eligible rooms.

## Compatibility implications

Same strategy/ties, completion body/status retained but failure semantics intentionally change.

## Risks

Stale failure write, lost failure telemetry, retries exhausted with no operator attention, incompatible API expectations.

## Alternatives rejected or deferred

**REJECTED / DEFERRED (recommendation, not owner selection):** Outbox/broker rejected by scope; infinite retry rejected; per-step eligibility filtering deferred pending policy approval.

## Approval status

**OWNER APPROVAL REQUIRED:** O16/O17 in [owner checklist](../owner-approval-checklist.md). No production implementation/migration approval has been received. See [detailed design](../routing-recovery-design.md). All new-policy tests and migration safety remain NOT TESTED.

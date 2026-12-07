# ADR-1C-008 — Research and Simulation Isolation

Date: 2026-11-30.

## Context

Simulation uses real services and legacy whole-Visit no-show, while pure experiments have distinct clocks/queue models.

## Problem

Translate the approved outcome into an explicit implementable policy without changing protected behavior or treating a proposal as deployed code.

## Approved business requirement

**BUSINESS REQUIREMENT APPROVED:** Preserve EWT/strategy/ties, historical artifacts and simulator semantics; exclude synthetic traffic from production expiry.

## Considered options

Visit-only marker; both Visit/Patient markers; global simulator policy rewrite.

## Recommended technical decision

**TECHNICAL DESIGN PROPOSED:** Require both markers null twice (discovery and locked validation), leave synthetic deadline null and legacy method intact. Future policy experiments require separate version/outputs/approval.

## Rationale

A legal EXPIRED transition changes workload input without changing EWT arithmetic; labeling prevents false experimental equivalence.

## Consequences

No new-policy experimental result is claimed; dedicated DB remains required for synthetic runs.

## Compatibility implications

No strategy/research file changes; future shared signature changes must retain legacy behavior.

## Risks

Malformed markers, accidental production DB simulation, comparing old/new policies as same experiment.

## Alternatives rejected or deferred

**REJECTED / DEFERRED (recommendation, not owner selection):** Simulator policy rewrite and historical regeneration rejected; new policy-aware experiments deferred.

## Approval status

**OWNER APPROVAL REQUIRED:** O11 in [owner checklist](../owner-approval-checklist.md). No production implementation/migration approval has been received. See [detailed design](../research-preservation-plan.md). All new-policy tests and migration safety remain NOT TESTED.

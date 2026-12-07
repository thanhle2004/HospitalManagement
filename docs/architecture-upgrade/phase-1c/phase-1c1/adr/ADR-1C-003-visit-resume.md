# ADR-1C-003 — Visit Resume

Date: 2026-11-30.

## Context

No current resume endpoint or suspension generation; existing routing is Visit-serialized and consumes durable READY work.

## Problem

Translate the approved outcome into an explicit implementable policy without changing protected behavior or treating a proposal as deployed code.

## Approved business requirement

**BUSINESS REQUIREMENT APPROVED:** Owning patient or authorized scoped nurse explicitly resumes, preserving completed care and producing at most one fresh allocation.

## Considered options

Plain active-state success; always conflict duplicates; suspension-generation checked current-state replay.

## Recommended technical decision

**TECHNICAL DESIGN PROPOSED:** Require expectedLifecycleVersion; one SUSPENDED→WAITING transition and audit, reconcile READY queue rows; dispatch existing routing separately.

## Rationale

Generation fencing prevents response-loss retries from resuming a later suspension (ABA), without generic idempotency infrastructure.

## Consequences

A successful response can show pending routing, not an assigned room. Later generation or terminal state yields controlled conflict.

## Compatibility implications

New API only; no replacement of valid assignment; new allocation/token/deadline, expired history retained.

## Risks

Missing audit retention, unauthorized nurse scope, absent READY work/inconsistent graph.

## Alternatives rejected or deferred

**REJECTED / DEFERRED (recommendation, not owner selection):** Unversioned resume rejected; immediate assignment guarantee rejected; generic receipt table deferred.

## Approval status

**OWNER APPROVAL REQUIRED:** O12/O15/O18 in [owner checklist](../owner-approval-checklist.md). No production implementation/migration approval has been received. See [detailed design](../resume-and-cancellation-design.md). All new-policy tests and migration safety remain NOT TESTED.

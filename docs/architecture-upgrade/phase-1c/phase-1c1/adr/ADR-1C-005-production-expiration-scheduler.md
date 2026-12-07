# ADR-1C-005 — Production Expiration Scheduler

Date: 2026-11-30.

## Context

Nest scheduling already supports a ten-second routing worker; expiration job does not exist.

## Problem

Translate the approved outcome into an explicit implementable policy without changing protected behavior or treating a proposal as deployed code.

## Approved business requirement

**BUSINESS REQUIREMENT APPROVED:** Proposed fifteen-second expiry cadence; independent locked scanner enforcement; repeat/multi-instance safe operation.

## Considered options

Single-instance mutex; distributed scheduler/Redis; bounded candidate discovery with existing DB locks.

## Recommended technical decision

**TECHNICAL DESIGN PROPOSED:** Default-off DB-controlled worker, 100 candidates/4 concurrent initially, one Visit transaction each; canonical locks and predicate revalidation; synthetic double exclusion.

## Rationale

Database state survives process restart, duplicates no-op and independent Visits can progress without hospital-wide serialization.

## Consequences

Fifteen seconds is not a latency SLA. Poison-row handling, partial batches, operational metrics and explicit activation gates required.

## Compatibility implications

No external infrastructure. Existing no-show simulation actor remains unchanged.

## Risks

Backlog starvation, long locks, mixed binaries, delayed cleanup while deadline still enforced.

## Alternatives rejected or deferred

**REJECTED / DEFERRED (recommendation, not owner selection):** Process-local correctness mutex and unbounded whole-batch transaction rejected; external scheduler deferred.

## Approval status

**OWNER APPROVAL REQUIRED:** O10/O11 in [owner checklist](../owner-approval-checklist.md). No production implementation/migration approval has been received. See [detailed design](../deadline-and-no-show-design.md). All new-policy tests and migration safety remain NOT TESTED.

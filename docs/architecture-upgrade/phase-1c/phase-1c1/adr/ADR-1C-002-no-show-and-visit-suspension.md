# ADR-1C-002 — No-show and Visit Suspension

Date: 2026-11-30.

## Context

Existing cancelNoShow cancels the entire Visit under a WAITING trigger; no production scheduler currently invokes it.

## Problem

Translate the approved outcome into an explicit implementable policy without changing protected behavior or treating a proposal as deployed code.

## Approved business requirement

**BUSINESS REQUIREMENT APPROVED:** Overdue WAITING allocation releases workload, revokes QR and suspends Visit without cancelling remaining workflow or automatically rerouting.

## Considered options

Explicit states; WAITING plus flags/CANCELLED plus reason; separate hold records.

## Recommended technical decision

**TECHNICAL DESIGN PROPOSED:** Add Visit SUSPENDED and assignment EXPIRED/expiredAt; expired step returns READY; delete Visit routing work and token atomically with one combined audit.

## Rationale

Explicit states distinguish released allocation from terminal Visit; parent gating avoids redundant suspended-step state.

## Consequences

All routing and workflow-edit gates must honor suspension. Completed/skipped examinations and dependencies remain intact.

## Compatibility implications

Old synthetic cancelNoShow remains separately preserved. Existing closed enum consumers need compatibility before activation.

## Risks

Missed gate can reroute; corrupt runtime/queue must fail closed; no implicit clinical cleanup.

## Alternatives rejected or deferred

**REJECTED / DEFERRED (recommendation, not owner selection):** Whole-Visit cancellation for new production expiry rejected; dedicated suspended-step enum and extra hold table rejected initially.

## Approval status

**OWNER APPROVAL REQUIRED:** O01–O04 in [owner checklist](../owner-approval-checklist.md). No production implementation/migration approval has been received. See [detailed design](../lifecycle-state-machine-design.md). All new-policy tests and migration safety remain NOT TESTED.

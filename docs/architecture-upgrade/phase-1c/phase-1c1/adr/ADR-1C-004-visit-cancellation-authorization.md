# ADR-1C-004 — Visit Cancellation Authorization

Date: 2026-11-30.

## Context

Visit.startedAt marks registration; assignment.startedAt/completion evidence describes actual care. NURSE role exists without lifecycle scope.

## Problem

Translate the approved outcome into an explicit implementable policy without changing protected behavior or treating a proposal as deployed code.

## Approved business requirement

**BUSINESS REQUIREMENT APPROVED:** Patient cancels own Visit only before any exam ever started; staff cancels only with no current exam, preserves completed history.

## Considered options

Current IN_PROGRESS absence; new duplicated first-start field; retained all-assignment evidence with conservative unknown handling.

## Recommended technical decision

**TECHNICAL DESIGN PROPOSED:** Use retained start/completion evidence; staff explicit hospital-scoped permission and required reason; lock Visit/all affected Rooms, preserve complete/skip and reject current IN_PROGRESS.

## Rationale

The patient rule is historical; staff rule is current safety. Existing evidence suffices for normal retained records.

## Consequences

Unknown legacy history fails closed for patient action; partially completed cancelled Visit remains visibly partial history.

## Compatibility implications

No discharge/billing/refund or staff override. New permission/action contracts, not broad queue.manage reuse.

## Risks

Lost imported history, overbroad hospital grants, permission change during in-flight validation.

## Alternatives rejected or deferred

**REJECTED / DEFERRED (recommendation, not owner selection):** Absence-only eligibility and role-only authorization rejected; fine-grained ward scope deferred unless owner chooses it.

## Approval status

**OWNER APPROVAL REQUIRED:** O12–O14/O18 in [owner checklist](../owner-approval-checklist.md). No production implementation/migration approval has been received. See [detailed design](../security-and-audit-design.md). All new-policy tests and migration safety remain NOT TESTED.

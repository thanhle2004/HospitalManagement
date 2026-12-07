# ADR-1C-001 — Assignment Check-in Deadline

Date: 2026-11-30.

## Context

Current assignment has assignedAt and token expiry but no dedicated arrival deadline. Token expiry also guards successful replay.

## Problem

Translate the approved outcome into an explicit implementable policy without changing protected behavior or treating a proposal as deployed code.

## Approved business requirement

**BUSINESS REQUIREMENT APPROVED:** Default ten-minute assignment deadline, globally administrator-configurable; scanner independently enforces it.

## Considered options

Use token expiry; application receipt time; locked primary-database time with dedicated deadline.

## Recommended technical decision

**TECHNICAL DESIGN PROPOSED:** Persist checkInDeadlineAt from one DB UTC assignedAt and committed config row. Initial scan requires locked validation time strictly before deadline; keep QR security expiry and replay independent.

## Rationale

A separate timestamp gives stable per-allocation policy, avoids backend clock skew and preserves Phase 1A replay duration.

## Consequences

Requests that arrive before deadline but wait beyond it reject. Config edits affect future allocations only. No token-clamp or travel-time rule.

## Compatibility implications

Existing scanner request/success payload unchanged; additive 409 code and DB-clock tests required.

## Risks

DB failover clock skew, QR TTL shorter than deadline, nullable legacy deadlines.

## Alternatives rejected or deferred

**REJECTED / DEFERRED (recommendation, not owner selection):** Token-only deadline and receipt-time reservation rejected as defaults; deadline extension deferred.

## Approval status

**OWNER APPROVAL REQUIRED:** O05–O08 in [owner checklist](../owner-approval-checklist.md). No production implementation/migration approval has been received. See [detailed design](../deadline-and-no-show-design.md). All new-policy tests and migration safety remain NOT TESTED.

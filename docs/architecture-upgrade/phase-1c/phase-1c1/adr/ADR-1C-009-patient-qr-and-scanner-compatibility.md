# ADR-1C-009 — Patient QR and Scanner Compatibility

Date: 2026-11-30.

## Context

Patient displays assignment QR; Device JWT and current room binding authorize POST /check-in. Future scanner smartphone is not implemented.

## Problem

Translate the approved outcome into an explicit implementable policy without changing protected behavior or treating a proposal as deployed code.

## Approved business requirement

**BUSINESS REQUIREMENT APPROVED:** Retain patient-displayed QR and authenticated room device scanning; no Dynamic Room QR or patient-scanned room code.

## Considered options

Existing device API with additive deadline errors; new patient check-in channel; shared rotating room QR.

## Recommended technical decision

**TECHNICAL DESIGN PROPOSED:** Keep login/check-in input and successful output; enforce separate initial deadline while preserving valid consumed-token replay, current device/version/room checks and deleted old-token rejection.

## Rationale

Supports future camera client without duplicating trusted lifecycle mutation or weakening scanner authorization.

## Consequences

No offline success; lifecycle read supplies deadline/QR availability; no camera/PWA code here.

## Compatibility implications

Existing HTTP statuses and response envelope retained; additive machine-readable error requires filter contract change and owner approval.

## Risks

Stale QR UI, device revocation, wrong room information leakage, hardware/HTTPS untested.

## Alternatives rejected or deferred

**REJECTED / DEFERRED (recommendation, not owner selection):** Room QR/patient self-scan rejected by approved architecture; QR regeneration and offline mutation deferred.

## Approval status

**OWNER APPROVAL REQUIRED:** O08/O15 in [owner checklist](../owner-approval-checklist.md). No production implementation/migration approval has been received. See [detailed design](../api-contract-design.md). All new-policy tests and migration safety remain NOT TESTED.

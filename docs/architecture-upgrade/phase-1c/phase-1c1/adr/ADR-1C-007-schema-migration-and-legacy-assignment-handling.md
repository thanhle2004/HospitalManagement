# ADR-1C-007 — Schema Migration and Legacy Assignment Handling

Date: 2026-11-30.

## Context

No dedicated deadlines; historical init migrations are not safe to replay on unknown legacy DB; actual production data is uninspected.

## Problem

Translate the approved outcome into an explicit implementable policy without changing protected behavior or treating a proposal as deployed code.

## Approved business requirement

**BUSINESS REQUIREMENT APPROVED:** Preserve care/history and introduce approved deadline/suspension behavior through reviewed migration.

## Considered options

A original assignedAt deadlines; B controlled transition grace; C new-assignment-only policy.

## Recommended technical decision

**TECHNICAL DESIGN PROPOSED:** Recommend additive schema, compatible all-instance/consumer release, option B once-only activation+600s grace with explicit QR exceptions and brief quiescent cutover.

## Rationale

Avoids sudden retrospective suspension while giving bounded policy transition; no destructive down migration after new states.

## Consequences

Owner notice/approval and migration rehearsal required; expired QR replacement is a one-time explicitly approved exception, not a new refresh feature.

## Compatibility implications

Synthetic and completed/in-service history unchanged; old binaries cannot safely interpret new states after activation.

## Risks

Migration locks/drift, missing history, cutover overrun, unreviewed token replacement.

## Alternatives rejected or deferred

**REJECTED / DEFERRED (recommendation, not owner selection):** Automatic retrospective backfill rejected as default; indefinite null-deadline legacy exemption is alternative only with owner acceptance.

## Approval status

**OWNER APPROVAL REQUIRED:** O04/O08–O10 in [owner checklist](../owner-approval-checklist.md). No production implementation/migration approval has been received. See [detailed design](../migration-and-rollout-plan.md). All new-policy tests and migration safety remain NOT TESTED.

# Approved business policy and proposed refinements

2026-11-30. Design only. The request is the authority for business policy; source is the authority for current behavior. All technical choices below remain **PROPOSED**, not implementation authorization.

| BUSINESS REQUIREMENT APPROVED | Required outcome |
|---|---|
| Assignment check-in deadline | Default 600 seconds after creation; authorized administrator can configure duration globally. No travel-time calculation. |
| No-show | Expire only an overdue WAITING assignment, release workload/QR authorization, suspend Visit, preserve history and unfinished workflow; no automatic replacement or whole-Visit cancellation. |
| Resume | Owning authenticated patient or authorized scoped nurse explicitly resumes; existing routing creates at most one new assignment with fresh QR and deadline. |
| Cancellation | Owner patient only before any exam has ever started; authorized scoped staff only when no exam is currently IN_PROGRESS; preserve completed history. |
| Expiration processing | Proposed production cadence 15 seconds, plus independent authoritative deadline validation inside scanner transaction. |
| Recovery | Retain RoutingQueue; no outbox, broker, distributed lock service or workflow engine. |
| QR | Patient displays opaque assignment QR; authenticated room device scans. Scanner smartphone is a future device client, not patient-scans-room QR. |

No approval is requested again for these outcomes. The request's immutable existing deadlines/future configuration rules are recommended consistency refinements, explicitly included in approval item O08 with their implementation implications.

## Technical recommendations awaiting approval

- Add Visit SUSPENDED and assignment EXPIRED. Keep existing active Visit WAITING representation; do not reinterpret Visit IN_PROGRESS or rename existing enums in this phase.
- Expired step becomes READY; unresolved descendants remain LOCKED. Suspension gates every routing entry point and workflow edit. No suspended-step enum is necessary.
- Persist an assignment deadline, sampled once from configuration; keep QR security expiry separate. Use primary-database UTC time after lock acquisition, strict initial check-in `< deadline`.
- Use persisted assignment start/completion evidence for patient cancellation, not Visit.startedAt. Unknown legacy history fails closed for patient cancellation.
- Resume commands identify the suspension generation using Visit.lifecycleVersion. A delayed retry cannot resume a later, unrelated suspension.
- Recommend explicit single-hospital scope permissions for the demonstration deployment. No implicit nurse authority and no inferred room scope. A room-scoped alternative requires further schema/design approval.
- Recommend controlled legacy WAITING transition grace and maintenance-window activation, not retrospective immediate expiration.

See [owner checklist](owner-approval-checklist.md) for the 18 unresolved choices, alternatives and blocking effects. A design GO means ready for review, not permission to apply migrations or start Phase 1C.2.

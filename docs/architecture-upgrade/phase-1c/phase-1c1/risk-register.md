# Phase 1C.1 risk register

2026-11-30. Proposed mitigations have not been implemented/tested. Severity is design/rollout impact, not an observed clinical incident. Owner decisions listed in [checklist](owner-approval-checklist.md).

| ID | Severity | Evidence / uncertainty | Impact | Mitigation / owner / phase |
|---|---|---|---|---|
| C1-R01 | HIGH | VERIFIED schema lacks SUSPENDED/deadline; old consumers use closed status unions | Mixed-version deployment routes or misdisplays held Visit | Compatible backend/client release before activation; O01–04; backend/frontend lead, 1C.2 |
| C1-R02 | HIGH | UNKNOWN actual legacy WAITING ages/token/history and migration drift | Mass unexpected suspension or unavailable QR during cutover | Approved grace/token exceptions, data-owner preflight and disposable rehearsal; O09; deployment owner, 1C.2 |
| C1-R03 | HIGH | VERIFIED Visit.startedAt is registration; history deletions/import completeness UNKNOWN | Patient cancellation incorrectly allowed after care | Retained assignment/start/completion evidence, deny unknown legacy; O13; workflow owner, 1C.2 |
| C1-R04 | HIGH | VERIFIED token lifetime independent of assignment; current replay rejects expired token | Clamp/refresh accidentally breaks replay or resurrects old QR | Separate deadline/security checks, TTL activation validation, old token deletion; O08; backend/security, 1C.2 |
| C1-R05 | HIGH | INFERRED delayed resume can arrive after another suspension | Obsolete intent starts new allocation | Required lifecycleVersion generation and once-per-transition audit; O15; backend/QA, 1C.2 |
| C1-R06 | HIGH | VERIFIED NURSE exists without scope/permissions | Overbroad or unauthorized staff action | Explicit hospital grants approved or design fine-grained scope before coding; O12/O14; owner/security, 1C.2 |
| C1-R07 | HIGH | VERIFIED pending queue exists but generic errors/exhaustion handling incomplete | Patient remains unassigned without visible recovery | Central gates, bounded retries, durable failure state, explicit reset; O16; backend/operations, 1C.3 |
| C1-R08 | HIGH | VERIFIED old runtime/workflow writers only know current enums | Skip/ad-hoc/route bypass suspension | Audit all writer guards incl skip resolver; real R13/R22 and suspended-edit tests; backend/QA, 1C.2 |
| C1-R09 | HIGH | VERIFIED simulator uses real domain services/legacy no-show | Production worker changes historical simulation semantics | Double marker checks, dedicated database, legacy path unchanged; O11; research owner, 1C.2/3 |
| C1-R10 | MEDIUM | INFERRED DB clock skew/failover or long locks | Boundary surprises, early/late expiry processing | DB UTC locked sample, precision tests, NTP/readiness and visible deadline; O06/07; deployment/QA, 1C.2 |
| C1-R11 | MEDIUM | PROPOSED bounded batches, unmeasured backlog | Worker delay/poison starvation, extra lock contention | Keyset/wrap, bounded failures, multi-instance/load rehearsal, delay metrics; operations, 1C.2/3 |
| C1-R12 | MEDIUM | VERIFIED completion handler can reject after commit | Client interprets completed exam as failure | Approved option C/read state, durable pending work; O17; API owner, 1C.3 |
| C1-R13 | MEDIUM | VERIFIED in-process notification only; websocket auth not lifecycle authority | Missed/stale UI invalidation | Authoritative no-store reads; no exactly-once claim; notification redesign deferred |
| C1-R14 | MEDIUM | VERIFIED RBAC edits not serialized with all lifecycle transactions | In-flight actor may finish after later revocation | Explicit final-validation linearization, test prevalidation revocation; stricter semantics require separate lock design; security/owner O12 |
| C1-R15 | MEDIUM | PROPOSED audit history in existing JSON | Missing required fields/retention destroys replay/history proof | Typed action validators, mandatory transaction audit, no auto deletion; O18; security/backend, 1C.2 |
| C1-R16 | MEDIUM | VERIFIED application parent locks enforce cross-row invariants | Direct SQL/new uncoordinated writers corrupt lifecycle | Require shared protocol, detect corrupt graph, no silent repair; backend/DB owner, all phases |
| C1-R17 | MEDIUM | UNKNOWN migrated schema/DDL lock duration; old init migration hazard | Blocking/data loss on deployment | Schema-only baseline approval, backup restore and additive migration rehearsal; deployment owner, 1C.2 |
| C1-R18 | LOW | VERIFIED unversioned relative reorder/Float limit and historical research lint/Turbopack caveats | Separate UX/build issues persist | Explicitly defer queue version/rebalance and unrelated fixes; no broader readiness claim |

No unresolved choice is hidden: O01–O18 require owner review. They block implementation/activation as indicated, not completion of a design package. New race outcomes, migration safety, two-phone hardware, production load and legal retention sufficiency remain NOT TESTED/UNKNOWN.

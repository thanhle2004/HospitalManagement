# Phase 0 final report

Finalized 2026-11-20 (Asia/Saigon); source inspection and command evidence collected 2026-11-19. Baseline is HEAD `6ba1e5ee7a0627ece12c42f83e9a4c9fd2e23525` plus existing uncommitted work. See [initial status](verification/initial-git-status.txt). This report does not claim the dirty tree equals a reproducible release commit.

## Verdict: CONDITIONAL GO

**INFERRED assessment**: proceed to a scoped Phase 1 design/hardening effort on the existing Next/Nest modular monolith. Do not treat this as approval to release new check-in channels, change routing, deploy schema changes, or run research on a real database. Database race verification, lifecycle hardening, nurse authorization and build gates below must precede affected feature rollout. Phase 1 has not been started.

## Architecture and verified baseline

**VERIFIED (source)**: Next App Router separates patient and staff routes with HttpOnly-cookie BFFs; Nest separates staff/patient/device authentication, effective permissions, workflow/room repositories and lifecycle services over Prisma/MySQL. There are 25 local Nest module files with no static module-import cycles detected; this is not a complete runtime dependency proof. Patient/queue views poll REST; a separate in-process Socket.IO invalidation gateway exists. Simulation shares real lifecycle services, while pure benchmark and research simulators maintain separate models.

**VERIFIED (source + mock/pure tests)**: production selects one global minimum EWT across eligible READY step-room pairs, with `EWT = (IN_PROGRESS + WAITING + CHECKED_IN) × effective average seconds`. Room override precedes type average; ties use EWT, step displayOrder, room sortOrder, step id, room id. WAITING is pre-arrival; check-in changes the same assignment and adds a physical queue entry, which is not counted again. No formula, policy or tie rule was changed.

**VERIFIED (execution)**: 285 distinct tests passed after narrow environmental retries. Backend build/typecheck and frontend lint/typecheck passed. Webpack production build and installed Edge PWA/staff browser suite passed. Backend lint still reports 15 pre-existing research unused-variable errors; default Turbopack still fails during CSS/PostCSS worker startup even with unrestricted access. All original failures and retry environments remain in [test matrix](regression-test-matrix.md).

## Priority findings

1. **HIGH, VERIFIED source / INFERRED race impact:** check-in validates before transaction and consumes token unconditionally; other lifecycle mutators do not share routing's Visit lock. Real MySQL interleavings remain UNKNOWN.
2. **HIGH, VERIFIED executed mock:** post-commit heartbeat failure rejects an otherwise successful check-in and prevents notifications. Repeat used QR is conflict, not stable idempotent success.
3. **HIGH, VERIFIED source:** no production no-show caller found; expired WAITING assignments can retain workload. Admin reorder is not coordinated with check-in locking and logs after its write.
4. **HIGH, VERIFIED source:** no dedicated room-display implementation/identity exists here; staff queue DTOs include patient name and phone. A future public screen needs a separate minimized contract.
5. **HIGH, UNKNOWN runtime:** disposable MySQL integration/concurrency and deployed schema/isolation were not verified. Existing schema uniqueness is not proof of deployed constraints.

See [risk register](risk-register.md) for all findings, evidence, severity and recommended phases. No CRITICAL live incident was verified.

## Mobile, QR and navigation readiness

**VERIFIED source + VM/browser tests:** patient service worker caches five explicit public assets only; dynamic API/QR/auth/RSC content is excluded. Installed Edge tests cover manifest/icon dimensions/scope, mocked session and QR rendering, logout, generic offline fallback and emulated install guidance. **NOT TESTED:** real iOS/Android, native install/camera and production HTTP-cache chain.

**VERIFIED source:** scanner JWT/check-in is functional in code and characterized by unit tests; no patient-scans-room endpoint exists. NURSE role exists but has no dedicated workspace; existing selection supports ADMIN/DOCTOR only. **INFERRED:** a nurse mobile UI can reuse the backend after scoped permissions/audit and shared check-in hardening.

**UNKNOWN:** external indoor navigation API, coordinates, mapping, travel estimator and live positioning. Local Room has stable integer id and unique roomNumber but no floor/building/location fields. The [adapter proposal](indoor-navigation-readiness.md) is explicitly UNVERIFIED and separates patient guidance, research estimates and positioning.

## Research preservation

**VERIFIED filesystem/source:** 11 benchmark directories inventoried, containing 36,490 files (~1.18 GB). Historical metrics are labeled as recorded, not freshly reproduced. Pure benchmark immediate enqueue/readiness order differs from physical check-in queue semantics. A future travel-aware candidate must model overlapping walking/service, arrival order, prearrival workload and uncertainty; travel + EWT is not presumed correct. No large benchmark, training, config overwrite or historical expected-output update occurred.

Source/schema and selected historical-root hashes were captured during the audit and compared at finalization; see [preservation check](verification/preservation-check.json). This is a bounded preservation check, not a byte-level verification of every large archived trace or a baseline before the user's existing changes.

## Completion criteria and limitations

| Criterion | Status / evidence |
|---|---|
| Architecture/modules/boundaries with diagram | COMPLETE — source evidence and generated inventory. |
| Visit/queue state machines and transition matrix | COMPLETE — source-level; all six entities described. |
| Routing/EWT semantics and check-in workload neutrality | COMPLETE — inspected implementation and executed mocked/pure regression cases. |
| Scanner QR and reported risk reassessment | COMPLETE — current behavior documented; no room QR implementation. |
| PWA/nurse readiness | COMPLETE assessment; physical-device verification INCOMPLETE / NOT TESTED. |
| Room display integration points | COMPLETE assessment — dedicated display absent here; external display UNKNOWN. |
| Navigation integration gaps | COMPLETE assessment; external contract validation INCOMPLETE. |
| Benchmark inventory/reproducibility assessment | COMPLETE inventory/model assessment; full historical replay INCOMPLETE and deliberately not run. |
| Regression inventory and execution reporting | COMPLETE for stated groups; disposable DB runtime verification INCOMPLETE. |
| Risk classification and Phase 1 verdict | COMPLETE — conditional gates stated. |
| Clean default build/lint baseline | INCOMPLETE — persistent Turbopack failure and existing research lint errors. |

This is a completed documentation audit with explicitly incomplete runtime/release gates; it is not an unconditional technical PASS.

## Recommended Phase 1 scope and gates

1. Establish a disposable MySQL environment and migration baseline; test the eight concurrency scenarios, complete journey, lost responses and invariant enforcement. No production reset.
2. Harden existing check-in/lifecycle and admin reorder with one agreed lock/transition protocol and stable replay/recovery semantics. Resolve post-commit heartbeat behavior and define production no-show policy before adding a second channel.
3. Define nurse workspace, room-scoped read/assist permissions and action audit; reuse existing backend and preserve current auth/API contracts through reviewed changes.
4. Resolve default build and existing lint gates; retain measured Webpack fallback only through an explicit project decision. Run physical PWA device and outward cache-header checks.
5. Agree room-display privacy/authentication/rotation design and external navigation room mapping/contract. Keep guidance-only work separate from travel-aware algorithm experiments.

No routing/EWT changes, new room QR, schema migration, dependency addition, commit or push was performed by this phase.

## Deliverables

- [Architecture audit](architecture-audit.md)
- [Lifecycle and invariants](lifecycle-and-invariants.md)
- [Routing/EWT baseline](routing-ewt-baseline.md)
- [PWA and nurse mobile readiness](pwa-and-mobile-readiness.md)
- [QR check-in and display audit](qr-checkin-audit.md)
- [Indoor navigation readiness](indoor-navigation-readiness.md)
- [Benchmark baseline](benchmark-baseline.md)
- [Regression test matrix](regression-test-matrix.md)
- [Risk register](risk-register.md)
- This final report, [source inventory](verification/source-inventory.md), historical inventory, hashes and command logs.

Only additional source file: `Backend/src/modules/check-in/check-in.phase0.spec.ts` (four mock-only tests). Existing production/research/PWA edits belonged to the starting checkout and were preserved.

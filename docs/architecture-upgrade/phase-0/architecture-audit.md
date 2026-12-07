# Phase 0 architecture audit

Audit date: 2026-11-19 (Asia/Saigon). Baseline: HEAD `6ba1e5ee7a0627ece12c42f83e9a4c9fd2e23525` **plus the existing dirty working tree**, not HEAD alone. See [initial status](verification/initial-git-status.txt). Research and PWA additions already existed. No production logic, schema, authentication contract, or historical benchmark was intentionally changed by this audit.

## Evidence convention

Every factual entry below is **VERIFIED — source inspection** unless explicitly marked otherwise. This convention also applies to tables/diagrams. Executed tests are separately identified as **VERIFIED — executed test**, with environment and limitations in [the test matrix](regression-test-matrix.md). **INFERRED** means a consequence/design assessment supported by source. **UNKNOWN** means unavailable evidence. A declared schema constraint is not proof that a deployed database has it. Recommendations are prospective, not verified implementation.

## Actual structure

```mermaid
flowchart LR
  Patient[Patient browser / scoped PWA] --> Next[Next.js App Router]
  Staff[Staff Admin / Doctor browser] --> Next
  Next --> BFF[Session and backend route handlers]
  BFF -->|Bearer JWT / no-store fetch| HTTP[Nest controllers / validation / guards]
  Scanner[Room QR scanner] -->|Device JWT| HTTP
  HTTP --> Auth[Staff / Patient / Device authentication]
  Auth --> RBAC[Database roles and permissions]
  HTTP --> Visits[Visits and dependency resolution]
  Visits -->|step-ready event| Routing[Production minimum EWT routing]
  Cron[10-second routing retry] --> Routing
  HTTP --> CheckIn[Check-in]
  HTTP --> Doctor[Doctor workflow]
  HTTP --> Queue[Admin queue reorder]
  Doctor --> Visits
  Routing --> Repos[Domain repositories]
  CheckIn --> Repos
  Doctor --> Repos
  Queue --> Repos
  Repos --> Prisma[Prisma / MySQL]
  Routing --> Events[In-process EventEmitter2]
  CheckIn --> Events
  Doctor --> Events
  Events --> WS[Socket.IO invalidation gateway]
  Sim[Guarded simulator / fixtures] --> Visits
  Sim --> CheckIn
  Sim --> Doctor
  Research[Pure benchmark / research episodes] --> Selector[Shared strategy classes]
  Routing --> Selector
  Auth --> Firebase[Firebase Admin phone verification]
```

The diagram distinguishes the available gateway from the current patient/staff clients: those queue/visit hooks poll REST, and are not wired to this general gateway. Simulation has its own socket client and gateway.

| Area | Responsibilities and concrete entry points |
|---|---|
| Backend bootstrap | `Backend/src/main.ts:14`: Nest app, Helmet, explicit CORS origins, request logging, response envelope, exception filter, Socket.IO adapter, optional Swagger. `src/app.module.ts:40`: global config, Prisma, event emitter, schedule and three guards. |
| Frontend bootstrap | `Frontend/src/app/layout.tsx`, `providers.tsx`: fonts, viewport, React Query/providers/toasts. Route groups separate staff from `/patient`; `src/proxy.ts:8` checks cookie presence only. |
| BFF | `/api/session`, `/api/backend/[...path]`, patient equivalents; server-only HttpOnly cookie handling, refresh deduplication, same-origin mutations, token endpoint blocking. `Frontend/src/lib/server/backend-session.ts:49` uses `cache: no-store`. Nest remains the actual authorization boundary. |
| Identity | `auth`, `patient-auth`, `device-auth` use separate secrets and Passport strategies. Staff and patient HTTP validation re-read tokenVersion; device also checks ACTIVE. `rbac` supports multiple roles/effective permissions alongside legacy User.role. |
| Master data | `users`, `patients`, `patient-types`, `room-types`, `rooms`, `devices`, `doctor-assignments`, `flows` manage staff/patients/catalogs/rooms/scanners/shifts/workflow DAGs. |
| Care lifecycle | `visits` snapshots workflows; `routing` chooses one step-room pair per Visit; `check-in` consumes visit QR and inserts physical queue entry; `doctor` claims/releases RoomRuntime and resolves dependencies; `admin-queue` reorders positions. |
| Cross-cutting | Global Prisma service; repositories accept a Prisma service or transaction client. Security rate limiter, request context, redaction, activity logging, health readiness. Some services directly access `tx` models as well as repositories. |
| Research | `simulation.module.ts` imports eleven domain modules; fixtures/orchestrator invoke real services and write physical-room state. Pure benchmark runner now delegates to `ResearchEpisodeController`; AI lab exposes guarded research jobs and subprocess inference. Standalone prearrival research remains outside Nest module registration. |

The [generated source inventory](verification/source-inventory.md) lists all local Nest module imports, frontend routes, controller/permission anchors, test files, and relevant schema definitions with line numbers. It is the detailed module dependency appendix.

## Boundaries and technical debt

| Finding | Classification and implication |
|---|---|
| Event-mediated Visits → Routing avoids a direct reverse module import | VERIFIED (source). Static module-import cycle result is in the inventory. This does not prove all provider/file imports acyclic. |
| Doctor depends on VisitsService and repositories from CheckIn/Routing/Rooms | VERIFIED (source). INFERRED: lifecycle synchronization is distributed across several services; future check-in channels should share one atomic command rather than duplicate mutations. |
| Simulator shares production services and database model | VERIFIED (source): default-off `SIMULATION_ENABLED`, room leases, synthetic identifiers. INFERRED HIGH consequence if enabled on a real database; the flag is not an isolation boundary. No simulator business APIs were called. |
| Two authentication implementations in frontend | VERIFIED (source): staff/patient cookie, refresh and proxy helpers largely parallel. INFERRED: fixes can diverge; preserve current contracts before extracting shared code. |
| Research and production share selectors but not queues/clocks | VERIFIED (source): research sorts by readiness/sequence; production appends on check-in and allows manual reorder. Shared strategy is not whole-system parity. |
| Events are in-process and post-commit | VERIFIED (source). No durable outbox or shared Socket.IO broker found in these modules. INFERRED: multi-instance delivery and crash recovery can miss invalidations; REST polling mitigates freshness, not event reliability. |
| General realtime authenticates signatures, unlike HTTP state checks | VERIFIED (source): `realtime.gateway.ts:73` verifies JWT only; no tokenVersion/account/session re-read, expiry timer, or RBAC check after connect. Payloads are identifiers, not full records; HTTP reads remain guarded. |
| Comments drift from code | VERIFIED (source): schema RoomRuntime comment says queue count drives ETA, but assignment repository drives it; schema RoutingDecision comment says unused, but routing writes it. AppModule comments understate simulator functionality. |

## Environment and external dependencies

VERIFIED (source): Node engine >=22; installed runtime for checks Node 22.13.1/npm 10.9.2 on Windows PowerShell. Package manifests declare Nest 10, Prisma 5.22/MySQL, Next 16.3.0, React 19.2.8, Socket.IO, Firebase, bcrypt, Joi/Zod, React Query/Zustand and Tailwind/PostCSS. Exact lockfiles remain authoritative; no install or upgrade was performed.

Required backend configuration (`Backend/src/config/validation.schema.ts`): MySQL `DATABASE_URL`; staff access/refresh, patient access/refresh and device access secrets (minimum 16 characters); production CORS allowlist. Configurable TTLs, OTP limits, Firebase identity, Swagger, audit retention and simulation flag are in `configuration.ts`. Defaults: staff 15m/7d, patient 30m/30d, device 12h, QR 1800s, retry limit 5. The frontend patient cookie defaults (15m/7d) differ from backend defaults (30m/30d); deployment overrides are UNKNOWN. Do not print real secret values.

Frontend uses `BACKEND_INTERNAL_URL` / `NEXT_PUBLIC_API_URL`, cookie TTL overrides, Firebase client settings, and Google Geist build-time font loading. The legacy OTP sender is a mock accepting dispatch without sending SMS (`patient-auth/otp-sender.service.ts`); Firebase is a separate path. Live provider availability, actual secrets, TLS/proxy topology, deployed migrations, database isolation and deployment replica count are UNKNOWN.

VERIFIED (source search): production scheduled routing retry exists every ten seconds. No production no-show scheduler was found; only the simulator calls `cancelNoShow`. Audit retention policy configuration is not evidence of an operational purge job.

## Integration assessment

INFERRED: the modular monolith can support a nurse frontend and navigation adapter without a separate backend. Preconditions are explicit nurse permissions/workspace, atomic channel-neutral check-in, display identity/privacy design, and measured DB concurrency. See [risks](risk-register.md), [mobile](pwa-and-mobile-readiness.md), [QR/display](qr-checkin-audit.md), and [navigation](indoor-navigation-readiness.md). No refactoring is part of Phase 0.

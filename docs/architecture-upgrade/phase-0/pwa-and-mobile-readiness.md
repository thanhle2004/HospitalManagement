# Patient PWA and nurse mobile readiness

Implementation findings below are **VERIFIED (source inspection)**; tests are separately identified. Physical iOS/Android testing is **NOT TESTED**. Browser emulation is not physical-device verification.

## Patient PWA

| Concern | Current implementation / evidence |
|---|---|
| Manifest | `Frontend/src/app/patient/manifest.webmanifest/route.ts`: name Smart Hospital; id/scope `/patient`; start `/patient/login`; standalone, portrait, Vietnamese; public revalidated manifest. |
| Icons/metadata | 192/512 PNGs, maskable 512 and Apple 180 asset paths; `src/app/patient/layout.tsx` publishes scoped manifest and Apple metadata. Staff root does not advertise patient manifest. PNG dimensions/installability are covered by browser tests, with actual run status in the matrix. |
| Viewport/safe areas | `src/app/layout.tsx` device width/initialScale/viewportFit cover; patient shell uses min-h-dvh, max-w-xl, safe-area top/bottom padding and fixed bottom navigation. Source inspection alone does not establish visual quality on every phone. |
| Registration | `patient-pwa.tsx:67`: production + secure context + service-worker availability; scope `/patient`, updateViaCache none; registration failure does not block online use. |
| Cache allowlist | `Frontend/public/patient-sw.js:6`: exactly generic offline HTML plus four public icons. Credential omission, no-store, redirect error at precache. Only these exact same-origin GET paths without a query are cache-served. |
| Dynamic content | Worker does not intercept API, mutations, RSC fetches, external URLs or generated QR assets. Patient document navigation is network-only with no-store, generic fallback on fetch failure. No runtime/app-shell cache or background sync. |
| Offline UI | In-memory offline state hides/inerts live children and shows reconnect prompt; worker reload fallback is generic and contains no patient records. Previously loaded data can still exist in process memory; this is not a promise to wipe browser memory. |
| Installation | User-clicked beforeinstallprompt, dismissible iOS instructions and standalone hiding. localStorage stores only a dismissal preference; Zustand stores profile in memory, not persisted credentials. |
| Session | Patient BFF stores access/refresh in HttpOnly, production Secure, SameSite=Lax cookies; refresh token never returned by generic proxy. Same-origin mutation check; server fetch no-store. Query cache is cleared on patient logout. |
| Protection | Proxy tests presence of either patient cookie; PatientGuard bootstraps session; Nest patient guard validates signed token and tokenVersion; `VisitsService.findDetailById` checks ownerPatientId. Cookie presence alone is not authentication. |

**VERIFIED (executed VM tests)**: four tests in `Frontend/tests/patient-pwa.test.mjs` pass: five-public-asset-only cache; omission of credentials; API/QR/RSC/staff/mutations untouched; network-only navigation/offline behavior; deletion restricted to old worker-owned caches. This confirms the worker logic under a mocked Fetch/Cache API. Browser and real-device claims must use [execution results](regression-test-matrix.md).

No sensitive patient information, tokens, generated QR or dynamic API response is added to the worker cache by the inspected code and exercised cases. **UNKNOWN**: every intermediary/browser HTTP cache configuration in deployment. `copyBackendResponse` forwards content type/request ID but does not explicitly set no-store on the outward response; server fetch no-store and service-worker bypass do not alone prove end-to-end HTTP cache policy. Add explicit response-cache regression coverage in Phase 1 before new sensitive endpoints.

## Build investigation

**VERIFIED (execution)**: default `npm run build` used Next 16.3.0 Turbopack and failed during `globals.css` PostCSS evaluation: child Node process exited 0 before connection. `postcss.config.mjs` uses `@tailwindcss/postcss`; no configuration was changed. A first npm `-- --webpack` invocation still logged Turbopack in this shell, so it is not treated as a Webpack check. Direct `node node_modules/next/dist/bin/next build --webpack` selected Webpack, compiled and typechecked, then failed creating a generated `_global-error.segments` directory with sandbox EPERM. The unrestricted Webpack retry passed; an unrestricted default Turbopack retry still failed at worker startup. The underlying environment/toolchain cause remains UNKNOWN. Installed Edge subsequently passed all seven PWA and four staff browser tests against the Webpack build; these are headless/emulated checks, not real-device testing.

## Nurse readiness and authorization

| Capability | Evidence and readiness |
|---|---|
| Nurse identity | UserRole.NURSE and database Role support exist. `20261001110000_staff_roles/migration.sql` adds NURSE with future-slice permissions; existence does not grant queue rights. Actual deployed role assignments UNKNOWN. |
| Dedicated routes | No `/nurse` workspace found in route inventory. `RbacService.selectWorkspace` and `Frontend/src/features/auth/workspace.ts` select ADMIN/DOCTOR or workspace-unavailable. |
| Queue management | `/admin/queue` read and reorder both require `queue.manage`, including fullName/phone in DTO. No least-privilege read/assist separation. |
| Check-in assistance | `POST /check-in` requires DeviceJwtAuthGuard; no nurse/patient self-check-in endpoint. Staff should not be given scanner credentials as a workaround. |
| Assignment visibility | `visits.read`, `rooms.read`, `doctor-assignments.manage` control corresponding endpoints. Doctor queue is scoped by confirmed duty room. Nurse-specific room scope is absent. |
| Elevated actions | `queue.manage`, `visits.steps.manage`, `devices.manage`, `routing.process`, `rbac.manage`, `staff.manage`, `simulation.manage` are separate permissions. Admin workspace access does not substitute for endpoint authorization. |
| Authentication | Staff BFF HttpOnly sessions; effective roles/permissions from current-session API; HTTP tokenVersion/status validation. Browser workspace guards are navigation helpers, backend permission guard is authoritative. |
| Audit | Queue reorder uses ActivityLog after mutation; RBAC changes log inside transaction. Doctor start/complete carry doctorId/timestamps but do not call ActivityLogService; check-in uses device-specific CheckInLog. There is no demonstrated comprehensive nurse action audit. |
| Responsiveness | Staff shell/sidebar and queue tables are desktop-oriented; patient shell is mobile-focused. Some responsive utility classes do not establish nurse mobile usability; physical-device/touch/keyboard/accessibility tests NOT TESTED. |

**INFERRED assessment**: existing Nest backend and Next application can support nurse mobile without a separate backend. Phase 1 should define nurse workspace, room scope, read versus reorder/assist permissions, explicit staff action audit, and reusable mobile views. Preserve patient cookie namespaces, separate secrets, current APIs and production routing. A nurse PWA is not already implemented merely because a NURSE role exists.

Real-device release checklist (all **NOT TESTED** here): iOS Safari installation and standalone relaunch, Android Chrome installation, real camera permission/scanning, cookie refresh after app suspension, Wi-Fi/cellular switches, expired/revoked QR recovery, safe areas with keyboard, touch targets, screen reader, logout on shared device. No future room-scanning functionality was built during this audit.

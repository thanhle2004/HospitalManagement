# Patient PWA

Implemented 2026-11-19. Patient PWA only; no backend contract, database, routing algorithm or staff workspace changes. Existing unrelated working-tree changes were preserved. No commit or push.

## Architecture

- Installed Next.js 16.3.0 App Router; native manifest and service worker, no new dependencies.
- `src/app/patient/layout.tsx` wraps both login and authenticated patient pages. Metadata is patient-only; root layout/viewport remain unchanged.
- `src/app/patient/manifest.webmanifest/route.ts` exposes `/patient/manifest.webmanifest` through a static App Router Route Handler typed with MetadataRoute.Manifest: Smart Hospital, start `/patient/login`, stable ID and scope `/patient`, portrait, standalone, sky theme `#0369a1`, slate background `#f8fafc`. This avoids the root manifest convention's automatic link on staff pages.
- Scope deliberately includes the existing `/patient` dashboard (a `/patient/` scope alone would exclude it). Worker navigation handling additionally checks exact `/patient` or `/patient/` prefix. Staff requests are never handled.
- Proxy exempts only the manifest in addition to the existing login exemption. Protected patient routes remain protected.
- Existing HttpOnly session cookies, bootstrap, Firebase OTP, refresh, logout and patient guard remain unchanged. No alternate authentication or token storage.
- Existing logo reused with white padding for 192/512, maskable 512 and Apple 180 icons. Regeneration script uses sharp already installed with Next.js.

## Installation UX

Patient login and authenticated pages offer a small in-flow install bar when a browser install event is available, or on iOS. No automatic install dialog. The browser prompt is invoked only by a user click. Safari instructions explain Share → Add to Home Screen → Add and Open as Web App where available. Other detected iOS browsers are directed to Safari.

Standalone detection uses display-mode plus iOS navigator.standalone. Installed apps hide guidance. Dismissal stores only a non-sensitive preference in localStorage; unavailable storage falls back to the mounted component's memory. Dismissal lasts until site storage is cleared. Browsers that do not emit an install event retain their own menu-based installation behavior.

Patient bottom content padding includes the bottom safe-area inset. Existing safe-area header/navigation and dynamic viewport height remain. The installation dialog has a constrained height and scrolls on small screens.

## Cache and update policy

`public/patient-sw.js` registers in production builds only, with scope `/patient` and updateViaCache `none`. HTTPS is required in production; localhost supports local verification. `next dev` does not register a worker. The worker script is served with no-store/no-cache headers.

Only five immutable, explicitly listed public files are cached in `smart-hospital-patient-static-v1`: the generic offline HTML and four icons. Precache requests omit credentials and reject redirects. There are no runtime cache writes and no caches of application JS/CSS, patient HTML, RSC payloads, API responses, records, QR codes or tokens. No background sync, push permissions or offline medical operations are added.

Patient document navigations use network with no-store; network failure returns the generic offline page. API failures remain API failures, never substituted with HTML. An already-open app hides patient content and controls when the browser reports offline; it displays a reconnect screen instead. Navigator online status is advisory: server outages still use existing request error handling and every operation still requires server validation.

On deployment, change the asset version path and cache version together when static assets change. New workers activate immediately (safe because no application bundles are cached) and delete only older caches with this application's prefix. They never force a page reload. Existing online pages continue using their own loaded app code until navigation/reload.

An initial online visit and successful worker installation are required for offline fallback. No offline sign-in or offline visit processing is supported. This policy covers the new service-worker Cache Storage; existing in-memory query caches and browser session/history behavior are not redesigned.

## Files

Created:

- `Frontend/src/app/patient/layout.tsx`
- `Frontend/src/app/patient/manifest.webmanifest/route.ts`
- `Frontend/src/features/patient-portal/components/patient-pwa.tsx`
- `Frontend/public/patient-sw.js`
- `Frontend/public/patient-pwa/v1/offline.html`
- `Frontend/public/patient-pwa/v1/icon-192.png`
- `Frontend/public/patient-pwa/v1/icon-512.png`
- `Frontend/public/patient-pwa/v1/maskable-512.png`
- `Frontend/public/patient-pwa/v1/apple-touch-icon.png`
- `Frontend/scripts/generate-patient-pwa-icons.mjs`
- `Frontend/tests/patient-pwa.test.mjs`
- `Frontend/e2e-pwa/patient-pwa.spec.ts`
- `Frontend/playwright.pwa.config.ts`
- `docs/patient-pwa.md`

Modified:

- `Frontend/src/proxy.ts`: public manifest exemption.
- `Frontend/next.config.ts`: worker response headers.
- `Frontend/src/features/patient-portal/components/patient-shell.tsx`: bottom safe area.
- `Frontend/package.json`: PWA test commands only; no dependency changes.

## Verification commands

Run in Frontend:

```powershell
npm run typecheck
npm run lint
npm run test:unit
npm run test:pwa
npm run build
# Alternative production bundler when Turbopack fails in the host environment:
node node_modules/next/dist/bin/next build --webpack
npm run test:pwa:browser
# If Playwright Chromium is absent but Microsoft Edge is installed:
$env:PWA_BROWSER_CHANNEL = 'msedge'
npm run test:pwa:browser
```

The browser suite starts a production server on port 3101 and uses mocked patient/staff APIs. It does not create database records, send OTP or exercise a real examination journey. Do not start it until the build finishes. Standard production deployment still uses the existing build/start scripts. In the default configuration install Playwright's Chromium browser before running the suite.

## Verification results — 2026-11-19

| Check | Result | Evidence / limits |
| --- | --- | --- |
| TypeScript | PASS | `npm run typecheck`; production build also typechecked |
| ESLint | PASS | Full frontend lint, plus targeted checks of all PWA files |
| Existing unit tests | PASS | 5 tests |
| PWA cache/security unit tests | PASS | 4 tests: allowlist, network-only sensitive requests, offline fallback, cache update cleanup |
| Default Turbopack build | FAIL (environment) | Restricted font fetch failed; elevated attempt hit CSS worker process startup failure |
| Production Webpack build | PASS | `node node_modules/next/dist/bin/next build --webpack`, including generated manifest route; elevated execution needed for host network/process access |
| Browser regression suite | PASS | 11 tests on installed Microsoft Edge (Chromium), production server on localhost:3101 |
| Patient/staff login accessibility and staff permissions | PASS | Browser checks; staff sessions mocked |
| Patient session restore, refresh, QR and logout | PASS with mocks | Existing UI contracts exercised, synthetic QR only; no real Firebase or backend session validation |
| Manifest/icons/iOS metadata | PASS | Manifest parsed without browser errors; PNG dimensions and HTTP responses checked |
| Service-worker registration/scope | PASS | Controlled patient page; staff page has no controller/manifest/install UI |
| Desktop installability diagnostics | PASS | Fresh non-incognito Edge profile returned zero `Page.getInstallabilityErrors`; no native install accepted |
| Offline fallback / cache contents | PASS | Browser offline/reload/reconnect and five-entry allowlist; sensitive responses never added |
| Install UX | PASS with emulation | Prompt only on click, iOS instructions/dismissal, standalone suppression |
| Mobile visual review | PASS with emulation | 390×844 screenshot inspected; install dialog fits and remains readable |
| Real iPhone / Android installation and standalone behavior | NOT TESTED | Requires physical devices and HTTPS deployment |
| Real OTP, visit registration, examination workflow | NOT TESTED | No database writes or real patient journey executed |
| Cross-deployment worker replacement | NOT TESTED in browser | Cleanup tested in unit harness; release checklist below covers actual deployment |

Initial browser runs identified a duplicate-text test locator and Next 16's changed capable metadata spelling. Both were corrected and the final 11-test run passed. Standard Playwright Chromium was unavailable, so the suite used installed Edge. Incognito contexts report `in-incognito` as expected; a separate normal-profile test verified zero installability errors. These desktop diagnostics do not establish Android install eligibility on a specific device.

Reference behavior checked against bundled Next.js 16.3.0 PWA/metadata docs and [MDN service-worker registration](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerContainer/register), [MDN install prompt](https://developer.mozilla.org/en-US/docs/Web/API/Window/beforeinstallprompt_event).

## Device release checklist (not a claim of completed device testing)

Use an HTTPS deployment, working Firebase configuration and authorized test accounts. Mobile localhost points to the phone, not the development PC; plain HTTP LAN URLs are not an adequate PWA installation test. Never disable certificate checks.

iPhone / Safari:

1. Open `/patient/login`, inspect the install hint, then use Share → Add to Home Screen. Enable Open as Web App if offered.
2. Launch the new Smart Hospital icon. Verify standalone chrome, icon/title and no repeated installation hint.
3. Manually authenticate. Check dashboard, services, visit QR, portrait scrolling, bottom navigation, keyboard and dialogs around device safe areas.
4. Close/reopen and refresh; verify existing session restoration. Log out and reopen; verify login is shown.
5. After an online launch, enable airplane mode: verify generic offline screen and unavailable patient actions. Reconnect and retry.

Android / Chrome:

1. Open HTTPS `/patient/login`. When offered, click the installation bar and accept the browser prompt; otherwise inspect Chrome's Install app/Add to Home screen menu.
2. Launch from the home screen. Verify standalone display, maskable icon appearance and hidden installation hint.
3. Repeat authentication, refresh, QR display, logout, navigation, keyboard/dialog and offline checks above.
4. Dismiss the guidance in a fresh browser profile and reload; verify no repeated prompt.

Update check: install one deployment, deploy a versioned static-asset update, revisit online and inspect Application → Cache Storage. Only the current patient cache should remain; unrelated origin caches must be preserved. An old open page must not be forcibly reloaded.

## Limitations

- Native installation acceptance, iOS/WebKit standalone behavior, Android launcher masks and physical safe areas require real-device testing.
- Logos reuse the existing raster source; higher-resolution original branding would improve large-icon sharpness.
- PWA does not supply the missing scanner UI. Swagger fallback from the manual examination test remains separate.
- The manual patient-journey ledger remains at Step 1 pending user confirmation. Automated mocked checks do not mark any journey step PASS.

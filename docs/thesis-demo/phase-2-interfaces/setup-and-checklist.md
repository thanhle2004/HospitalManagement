# Three-device demo setup and checklist

These are owner-executed instructions, not a record of database operations performed by the agent. Use synthetic patient information. No existing application database may be used for this preparation.

## 1. Isolated database — authorization gate

Before creation, migration, seeding or lifecycle activation, explicitly authorize an isolated `smart_hospital_demo` on a specified local MySQL instance. Record the expected host, port, server UUID and account. Use a dedicated account granted access **only** to that schema; verify `SHOW GRANTS`. A schema name alone does not establish isolation.

Using the intended MySQL connection, verify `SELECT @@hostname, @@port, @@server_uuid, CURRENT_USER(), DATABASE();` against the recorded identity. Create the separate empty schema only after authorization. Select it and repeat the identity query. Stop if any value differs. Do not change `Backend/.env` or use its existing application URL. Do not run reset, migrate dev or db push.

In a new backend terminal, explicitly set `DATABASE_URL` to that identity-verified demo account/schema. Do not paste credentials into reports or source control. Review its parsed hostname, port and final path locally; the path must be `/smart_hospital_demo`. In that terminal only:

```powershell
Set-Location Backend
# Set $env:DATABASE_URL to the separately authorized, verified demo URL first.
node node_modules/prisma/build/index.js migrate deploy
node node_modules/prisma/build/index.js generate
npm run prisma:seed
```

Use the official migration history. Run the existing seed once on the empty demo schema: it includes services, room runtimes, multiple rooms, active room scanners, doctor accounts and confirmed duties. It also creates legacy demonstration Visits and cleans its sample patients' Visits on repeat; do not rerun it during a demo. Do not use those seeded Visits for lifecycle validation. Seed scanner codes are `QR-<roomNumber>` and the fixture secret is `Scanner123!`; doctors use `Doctor123!` (fixtures only). Seed admin is `admin@hospital.local`, with `SEED_ADMIN_PASSWORD` or the seed's default. Review `Backend/prisma/seed.ts` for all fixtures. These public fixture credentials are only appropriate in the private isolated demo.

Start the backend with the same explicit demo `DATABASE_URL`, and use the existing Admin Roles interface to assign the seeded admin the ADMIN role and required catalog permissions, including `flows.manage`, `rooms.manage`, `devices.manage` and `doctor-assignments.manage`. Legacy ADMIN has an `rbac.manage` bootstrap fallback; other permissions are not automatic. Verify doctor effective DOCTOR role and `doctor.workflow` permission. Sign in again after grants. Confirm active duties (e.g. `bs.cuong@hospital.local` → TN01, `bs.trang@hospital.local` → CLS306, `bs.a@hospital.local` → P101). Other fixtures provide duties for the other service types.

For a short dependent workflow, create a two-step service through existing Admin Services: vital signs, then Internal with a dependency on vital signs. Alternatively use the seeded `DIABETES_SCREENING` package (vitals → lab → Internal) and its confirmed room doctors. EWT may choose any eligible room of each type; use the room actually assigned by the backend, and confirm a doctor duty there through existing administration if necessary. Never override a room in the scanner.

Lifecycle read/resume/cancel uses the existing patient API and server eligibility. A lifecycle administrator requires effective ADMIN and explicit `lifecycle.config.read` / `lifecycle.config.manage`. Optional nurse lifecycle permissions are outside the three-device requirement. Keep both lifecycle flags OFF while preparing fixtures. The seed's legacy active assignments may be unprepared: finish or cancel them using existing APIs, or review/defer them through the documented Phase 1C.2 preparation mechanism. Do not mark unknown history verified. The Phase 1C.2 validation report contains the exact unprepared-assignment query; it must return zero before activation.

Only after separate explicit authorization of activation on the reverified demo target, use a demo-only MySQL login path and a single identity-checked session to enable `policy_enabled` and `expiration_scheduler_enabled` in `lifecycle_policy_config` (id 1). Keep the default 600-second check-in deadline and QR TTL 1800 seconds. Inspect the row and confirm flags; do not enable flags on the application database. The lifecycle configuration HTTP API changes deadline configuration; it does not activate these flags. Then register a **fresh** Firebase test patient and create a fresh Visit from the Patient PWA. This ensures complete creation history. Database preparation and activation were intentionally not executed in Phase 2.

## 2. Laptop and trusted HTTPS

Use Node **24+** for the frontend: the added current ZXing dependency declares Node 24. Backend requires Node 22+. Install locked dependencies with `npm ci`. Frontend production build is `node node_modules/next/dist/bin/next build --webpack`; run with `npm start -- --hostname 0.0.0.0` on port 3001. Backend `npm run start:dev` listens on port 3000 on all interfaces through Nest's existing `listen(port)` call. Keep MySQL bound to loopback and blocked from phones.

Recommended no-purchase setup: install Tailscale on the laptop and both phones using an eligible [free Personal account](https://tailscale.com/docs/account/manage-plans/free-plans-discounts), join the same private tailnet, enable its HTTPS support and run `tailscale serve --bg 3001` on the laptop. Use the printed stable `https://<laptop>.<tailnet>.ts.net` URL on all three devices. Serve stays private; do not enable Funnel or forward database/API ports. This adds a private network app, no hardware. See [Tailscale Serve](https://tailscale.com/docs/features/tailscale-serve) and [CLI reference](https://tailscale.com/docs/reference/tailscale-cli/serve). Stop sharing afterward with `tailscale serve reset`. Keep all devices on the same Wi-Fi and disable guest/client isolation.

Pure-LAN alternative: a laptop HTTPS reverse proxy with a certificate for its LAN hostname/IP from a local CA, with that CA explicitly trusted on **both phones** (iOS also requires enabling full certificate trust). Provide DNS resolution for that hostname on phones and authorize it in Firebase. A certificate warning bypass is not a reliable secure context. Plain `http://192.168.x.x:3001` does **not** provide camera access. [MDN camera requirements](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia).

Frontend environment before building:

```text
BACKEND_INTERNAL_URL=http://127.0.0.1:3000
NEXT_PUBLIC_FIREBASE_API_KEY=<demo Firebase web key>
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=<project>.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=<demo project>
NEXT_PUBLIC_FIREBASE_APP_ID=<demo web app id>
NEXT_PUBLIC_FIREBASE_AUTH_TESTING=false
```

The three workspaces call same-origin BFFs: staff `/api/backend`, patient `/api/patient/backend`, scanner `/api/scanner`. Smartphone browser requests never need to call laptop `localhost:3000`. Patient/staff sessions retain their existing HttpOnly cookies; scanner access tokens are memory-only and require login after reload. Scanner proxy accepts only login, identity and check-in; no arbitrary upstream paths. Mutations retain same-origin protection; if using an HTTPS reverse proxy, preserve Host/forwarded host/protocol so the origin check sees the public HTTPS origin. Test an actual login POST before the demo.

Set backend `CORS_ORIGINS` to the exact chosen frontend HTTPS origin (comma-separated if multiple). CORS credentials remain false because the browser uses same-origin BFF requests. Patient visit and doctor queue updates use existing 5-second polling, not WebSockets. `NEXT_PUBLIC_WS_URL` is only used by the simulation workspace; if that optional workspace is used, provide a reachable HTTPS backend proxy and allow that exact origin in backend Socket.IO CORS. An HTTPS page must not open an insecure `ws://` connection. No simulation work is needed for this demo.

For direct LAN HTTPS, permit only the HTTPS reverse-proxy port on Windows Private networks, restricted to the local subnet. Do not disable the firewall or permit MySQL. With Tailscale Serve, permit the Tailscale app on the private network as needed; no public router forwarding is necessary. Do not expose port 3000 to phones when using the BFF.

## 3. Firebase and installation

Enable Phone provider in the demo Firebase project, add the chosen HTTPS hostname to authorized domains, configure fictional test numbers/codes, and ensure backend Firebase Admin credentials target the same project. Keep service-account keys outside the frontend. Test-number sign-in sends no SMS; no purchase is necessary. The production build preserves reCAPTCHA and ignores the development-only testing bypass. Internet access is needed for Firebase/reCAPTCHA; verify authentication from the actual phone browser. See [Firebase phone authentication](https://firebase.google.com/docs/auth/web/phone-auth). Real SMS requires separate Firebase billing/quota configuration and is unnecessary for this demo.

Phone 1 opens `/scanner`; Phone 2 opens `/patient/login`; laptop opens `/doctor`. Install each phone's workspace from that path (Android browser Install/Add to Home screen; iPhone Safari Share → Add to Home Screen). They have distinct manifest identities and scopes; scanner currently shares hospital icon artwork. Patient caches only its pre-existing versioned static assets and generic offline page. Scanner caches nothing and offers no offline check-in. Reconnect before retrying any uncertain network result; backend idempotency remains authoritative.

## 4. Manual Phase 3 checklist

- [ ] Confirm synthetic isolated DB identity, policy activation authorization, fresh Visit, private HTTPS, correct Firebase project, phone network connectivity and certificate trust.
- [ ] Patient phone: login with Firebase test number, choose dependent package, register once; check mobile layout, assigned room, progress, clear QR and check-in deadline. No invented queue position/ETA should appear.
- [ ] Scanner phone: install and login with the actual assigned room's device code/secret; verify displayed room. Grant rear-camera permission; read QR from the **patient phone**. Verify success, actual returned queue position and readiness for a different QR. Hold the same QR in view: no repeated request flood.
- [ ] Laptop: login as doctor for that room, confirm duty if necessary, observe checked-in patient within five seconds; start and complete exam. Confirm queue refresh and next room/QR on the patient phone.
- [ ] Scanner: logout and login as the next assigned room device. Scan the new patient QR, finish remaining exams and verify Visit COMPLETED with no QR.
- [ ] Wrong-room, random/invalid QR, expired token, passed deadline and duplicate/replayed QR: clear backend feedback; no duplicate queue entry. Remove the QR from view for two seconds before retrying the same code.
- [ ] On a fresh Visit, wait past deadline: QR disappears, Visit becomes SUSPENDED; resume if permitted and verify a fresh assignment; old QR must fail. Separately cancel a fresh eligible Visit with confirmation; verify CANCELLED and no QR.
- [ ] Deny camera permission and recover through browser settings/retry; pause/reopen; background and return; logout, reload or navigate away. Verify the camera privacy indicator turns off when stopped. Reload requires device login; changing devices never allows a typed room override.
- [ ] Interrupt network during scan: no false success; reconnect and retry after removing QR. Expire/revoke device session: login is required again. Check patient QR hides on lost connectivity/stale data.
- [ ] Inspect browser caches: no credentials, patient QR, API responses or authenticated HTML. Install/launch Patient and Scanner separately; confirm existing Patient offline behavior remains.

Automated canvas-camera tests are not physical camera or three-device evidence. Owner performs these checks in Phase 3.

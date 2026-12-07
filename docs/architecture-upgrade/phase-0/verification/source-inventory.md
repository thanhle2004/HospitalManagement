# Source inventory

VERIFIED (source/filesystem inspection), not runtime verification.

## Nest module imports

| Source | Imported local modules |
|---|---|
| `Backend/src/app.module.ts` | `Backend/src/prisma/prisma.module.ts`, `Backend/src/modules/users/users.module.ts`, `Backend/src/modules/auth/auth.module.ts`, `Backend/src/modules/patients/patients.module.ts`, `Backend/src/modules/patient-auth/patient-auth.module.ts`, `Backend/src/modules/room-types/room-types.module.ts`, `Backend/src/modules/patient-types/patient-types.module.ts`, `Backend/src/modules/rooms/rooms.module.ts`, `Backend/src/modules/devices/devices.module.ts`, `Backend/src/modules/doctor-assignments/doctor-assignments.module.ts`, `Backend/src/modules/flows/flows.module.ts`, `Backend/src/modules/visits/visits.module.ts`, `Backend/src/modules/routing/routing.module.ts`, `Backend/src/modules/device-auth/device-auth.module.ts`, `Backend/src/modules/check-in/check-in.module.ts`, `Backend/src/modules/doctor/doctor.module.ts`, `Backend/src/modules/realtime/realtime.module.ts`, `Backend/src/modules/activity-log/activity-log.module.ts`, `Backend/src/modules/admin-queue/admin-queue.module.ts`, `Backend/src/modules/health/health.module.ts`, `Backend/src/modules/simulation/simulation.module.ts`, `Backend/src/common/security/security.module.ts`, `Backend/src/modules/rbac/rbac.module.ts` |
| `Backend/src/common/security/security.module.ts` |  |
| `Backend/src/modules/activity-log/activity-log.module.ts` |  |
| `Backend/src/modules/admin-queue/admin-queue.module.ts` | `Backend/src/modules/check-in/check-in.module.ts`, `Backend/src/modules/activity-log/activity-log.module.ts` |
| `Backend/src/modules/auth/auth.module.ts` | `Backend/src/modules/users/users.module.ts`, `Backend/src/modules/rbac/rbac.module.ts`, `Backend/src/modules/activity-log/activity-log.module.ts`, `Backend/src/modules/auth/staff-session-persistence.module.ts` |
| `Backend/src/modules/auth/staff-session-persistence.module.ts` |  |
| `Backend/src/modules/check-in/check-in.module.ts` | `Backend/src/modules/devices/devices.module.ts`, `Backend/src/modules/routing/routing.module.ts`, `Backend/src/modules/visits/visits.module.ts` |
| `Backend/src/modules/device-auth/device-auth.module.ts` | `Backend/src/modules/devices/devices.module.ts` |
| `Backend/src/modules/devices/devices.module.ts` | `Backend/src/modules/rooms/rooms.module.ts` |
| `Backend/src/modules/doctor/doctor.module.ts` | `Backend/src/modules/doctor-assignments/doctor-assignments.module.ts`, `Backend/src/modules/routing/routing.module.ts`, `Backend/src/modules/check-in/check-in.module.ts`, `Backend/src/modules/rooms/rooms.module.ts`, `Backend/src/modules/visits/visits.module.ts` |
| `Backend/src/modules/doctor-assignments/doctor-assignments.module.ts` | `Backend/src/modules/users/users.module.ts`, `Backend/src/modules/rooms/rooms.module.ts` |
| `Backend/src/modules/flows/flows.module.ts` | `Backend/src/modules/room-types/room-types.module.ts` |
| `Backend/src/modules/health/health.module.ts` |  |
| `Backend/src/modules/patient-auth/patient-auth.module.ts` | `Backend/src/modules/patients/patients.module.ts` |
| `Backend/src/modules/patient-types/patient-types.module.ts` |  |
| `Backend/src/modules/patients/patients.module.ts` | `Backend/src/modules/patient-types/patient-types.module.ts`, `Backend/src/modules/activity-log/activity-log.module.ts`, `Backend/src/modules/rbac/rbac.module.ts` |
| `Backend/src/modules/rbac/rbac.module.ts` | `Backend/src/modules/activity-log/activity-log.module.ts` |
| `Backend/src/modules/realtime/realtime.module.ts` | `Backend/src/modules/visits/visits.module.ts`, `Backend/src/modules/doctor-assignments/doctor-assignments.module.ts` |
| `Backend/src/modules/room-types/room-types.module.ts` |  |
| `Backend/src/modules/rooms/rooms.module.ts` | `Backend/src/modules/room-types/room-types.module.ts` |
| `Backend/src/modules/routing/routing.module.ts` | `Backend/src/modules/visits/visits.module.ts`, `Backend/src/modules/rooms/rooms.module.ts`, `Backend/src/modules/room-types/room-types.module.ts` |
| `Backend/src/modules/simulation/simulation.module.ts` | `Backend/src/modules/patient-types/patient-types.module.ts`, `Backend/src/modules/patients/patients.module.ts`, `Backend/src/modules/visits/visits.module.ts`, `Backend/src/modules/users/users.module.ts`, `Backend/src/modules/doctor-assignments/doctor-assignments.module.ts`, `Backend/src/modules/rooms/rooms.module.ts`, `Backend/src/modules/devices/devices.module.ts`, `Backend/src/modules/check-in/check-in.module.ts`, `Backend/src/modules/doctor/doctor.module.ts`, `Backend/src/modules/routing/routing.module.ts` |
| `Backend/src/modules/users/users.module.ts` | `Backend/src/modules/activity-log/activity-log.module.ts`, `Backend/src/modules/auth/staff-session-persistence.module.ts` |
| `Backend/src/modules/visits/visits.module.ts` | `Backend/src/modules/flows/flows.module.ts`, `Backend/src/modules/room-types/room-types.module.ts` |
| `Backend/src/prisma/prisma.module.ts` |  |

Static module-import cycles: none detected. Not a complete runtime/provider or TypeScript import-cycle proof.

## Controller route and permission anchors

### Backend/src/app.controller.ts

```text
5: @Controller()
9: @Public()
10: @Get()
```

### Backend/src/modules/activity-log/activity-log.controller.ts

```text
10: @Permissions('audit.read')
11: @Controller('activity-logs')
15: @Get()
```

### Backend/src/modules/admin-queue/admin-queue.controller.ts

```text
11: @Permissions('queue.manage')
12: @Controller('admin/queue')
16: @Get()
23: @Post(':id/move-to-front')
35: @Post(':id/move-after/:targetId')
```

### Backend/src/modules/auth/auth-sessions.controller.ts

```text
34: @Controller('api/v1/auth/sessions')
43: @Public()
44: @Post()
53: @Public()
54: @Post('refresh')
63: @Get('current')
75: @Delete('current')
86: @Get('active')
94: @Delete('others')
105: @Delete(':id')
```

### Backend/src/modules/auth/auth.controller.ts

```text
22: @Controller('auth')
29: @Public()
30: @Post('login')
39: @Public()
40: @Post('refresh')
49: // Không @Public() => JwtAuthGuard global tự yêu cầu access token hợp lệ
50: @Post('logout')
```

### Backend/src/modules/check-in/check-in.controller.ts

```text
13: @Public() // bỏ qua JwtAuthGuard (Staff, global) — DeviceJwtAuthGuard tự xác thực riêng
14: @UseGuards(DeviceJwtAuthGuard)
15: @Controller('check-in')
19: @Post()
```

### Backend/src/modules/device-auth/device-auth.controller.ts

```text
19: @Public() // Toàn bộ controller này bỏ qua JwtAuthGuard (Staff, global)
20: @Controller('device-auth')
27: @Post('login')
```

### Backend/src/modules/devices/devices.controller.ts

```text
30: @Permissions('devices.manage')
31: @Controller('devices')
35: @Post()
44: @Get()
51: @Get(':id')
58: @Patch(':id')
65: @Patch(':id/status')
75: @Post(':id/regenerate-secret')
```

### Backend/src/modules/doctor/doctor.controller.ts

```text
13: @Permissions('doctor.workflow')
14: @Controller('doctor')
18: @Get('duty-assignments')
25: @Post('duty-assignments/:id/confirm-room')
35: @Get('queue')
44: @Post('visit-assignments/:id/start')
54: @Post('visit-assignments/:id/complete')
```

### Backend/src/modules/doctor-assignments/doctor-assignments.controller.ts

```text
28: @Controller('doctor-assignments')
34: @Permissions('doctor-assignments.manage')
35: @Post()
44: @Permissions('doctor-assignments.manage')
45: @Get()
54: @Permissions('doctor-assignments.manage')
55: @Get(':id')
62: @Permissions('doctor-assignments.manage')
63: @Patch(':id/end')
70: @Permissions('doctor-assignments.manage')
71: @Delete(':id')
```

### Backend/src/modules/flows/flows.controller.ts

```text
33: @Controller('flows')
43: @Permissions('flows.manage')
44: @Post()
51: @Get()
52: @Permissions('flows.read')
59: @Get(':flowId')
60: @Permissions('flows.read')
69: @Permissions('flows.manage')
70: @Patch(':flowId')
80: @Permissions('flows.manage')
81: @Delete(':flowId')
90: @Permissions('flows.manage')
91: @Post(':flowId/steps')
100: @Permissions('flows.manage')
101: @Patch(':flowId/steps/:stepId')
111: @Permissions('flows.manage')
112: @Delete(':flowId/steps/:stepId')
126: @Permissions('flows.manage')
127: @Post(':flowId/dependencies')
139: @Permissions('flows.manage')
140: @Delete(':flowId/dependencies/:stepId/:requiredStepId')
```

### Backend/src/modules/flows/patient-flows.controller.ts

```text
11: @Public()
12: @UseGuards(PatientJwtAuthGuard)
13: @Controller('patient/flows')
17: @Get()
24: @Get(':flowId')
```

### Backend/src/modules/health/health.controller.ts

```text
8: @Controller('health')
15: @Public()
16: @Get('live')
21: @Public()
22: @Get('ready')
29: @Public()
30: @Get()
```

### Backend/src/modules/patient-auth/patient-auth-challenges.controller.ts

```text
18: @Public()
19: @Controller('api/v1/patient-auth')
26: @Post('otp-challenges')
```

### Backend/src/modules/patient-auth/patient-auth.controller.ts

```text
30: @Public() // Toàn bộ controller này bỏ qua JwtAuthGuard (Staff, global) — patient dùng token khác hẳn
31: @Controller('patient-auth')
39: @Post('firebase/session')
68: @Post('phone/request-otp')
78: @Post('phone/verify')
89: @Post('phone/register')
97: @Post('register/request-otp')
105: @Post('register/verify')
116: @Post('login/request-otp')
124: @Post('login/verify')
133: @Post('refresh')
149: @Post('logout')
152: @UseGuards(PatientJwtAuthGuard) // route duy nhất trong controller này cần JWT Patient hợp lệ
```

### Backend/src/modules/patient-types/patient-types.controller.ts

```text
27: @Controller('patient-types')
31: @Permissions('patient-types.manage')
32: @Post()
39: @Get()
40: @Permissions('patient-types.read')
47: @Get(':id')
48: @Permissions('patient-types.read')
55: @Permissions('patient-types.manage')
56: @Patch(':id')
66: @Permissions('patient-types.manage')
67: @Delete(':id')
```

### Backend/src/modules/patients/admin-patients.controller.ts

```text
24: @Permissions('patients.manage')
25: @Controller('admin/patients')
33: @Get()
44: @Get(':id')
53: @Patch(':id/patient-type')
```

### Backend/src/modules/patients/patients.controller.ts

```text
12: @Public() // bỏ qua JwtAuthGuard (Staff, global) — PatientJwtAuthGuard bên dưới tự xác thực riêng
13: @UseGuards(PatientJwtAuthGuard)
14: @Controller('patients')
18: @Get('me')
```

### Backend/src/modules/rbac/rbac.controller.ts

```text
14: @Permissions('rbac.manage')
15: @Controller('api/v1')
19: @Get('permissions')
22: @Get('roles')
25: @Get('staff')
28: @Post('roles')
31: @Patch('roles/:id')
34: @Get('staff/:userId/roles')
37: @Post('staff/:userId/roles')
43: @Delete('staff/:userId/roles/:roleCode')
```

### Backend/src/modules/room-types/room-types.controller.ts

```text
27: @Controller('room-types')
31: @Permissions('room-types.manage')
32: @Post()
39: @Permissions('room-types.read')
40: @Get()
47: @Get(':id')
48: @Permissions('room-types.read')
55: @Permissions('room-types.manage')
56: @Patch(':id')
63: @Permissions('room-types.manage')
64: @Delete(':id')
```

### Backend/src/modules/rooms/rooms.controller.ts

```text
27: @Controller('rooms')
31: @Permissions('rooms.manage')
32: @Post()
39: @Get()
40: @Permissions('rooms.read')
47: @Get(':id')
48: @Permissions('rooms.read')
55: @Permissions('rooms.manage')
56: @Patch(':id')
63: @Permissions('rooms.manage')
64: @Patch(':id/status')
```

### Backend/src/modules/routing/routing.controller.ts

```text
8: @Controller('routing')
12: @Permissions('routing.process')
13: @Post('process-now')
```

### Backend/src/modules/users/staff.controller.ts

```text
14: @Permissions('staff.manage')
15: @Controller('api/v1/staff')
19: @Post()
28: @Patch(':id/status')
```

### Backend/src/modules/users/users.controller.ts

```text
33: @Controller('users')
39: @Permissions('staff.manage')
40: @Post('doctors')
47: @Permissions('staff.manage')
48: @Get('doctors')
55: @Permissions('staff.manage')
56: @Get('doctors/:id')
63: @Permissions('staff.manage')
64: @Patch('doctors/:id/lock')
71: @Permissions('staff.manage')
72: @Patch('doctors/:id/unlock')
81: @Get('me')
88: @Patch('me')
99: @Post('me/change-password')
```

### Backend/src/modules/visits/visits.controller.ts

```text
21: @Controller('visits')
27: @Public()
28: @UseGuards(PatientJwtAuthGuard)
29: @Post()
41: @Public()
42: @UseGuards(PatientJwtAuthGuard)
43: @Get('me')
50: @Public()
51: @UseGuards(PatientJwtAuthGuard)
52: @Get('me/:id')
66: @Get()
67: @Permissions('visits.read')
74: @Get(':id')
75: @Permissions('visits.read')
84: @Permissions('visits.steps.manage')
85: @Post(':id/steps')
94: @Permissions('visits.steps.manage')
95: @Post(':id/steps/:stepId/skip')
```

## Frontend route inventory

- `Frontend/src/app/(staff)/admin/activity-logs/page.tsx`
- `Frontend/src/app/(staff)/admin/ai-routing-lab/page.tsx`
- `Frontend/src/app/(staff)/admin/devices/page.tsx`
- `Frontend/src/app/(staff)/admin/doctor-assignments/page.tsx`
- `Frontend/src/app/(staff)/admin/doctors/page.tsx`
- `Frontend/src/app/(staff)/admin/layout.tsx`
- `Frontend/src/app/(staff)/admin/page.tsx`
- `Frontend/src/app/(staff)/admin/patient-types/page.tsx`
- `Frontend/src/app/(staff)/admin/patients/page.tsx`
- `Frontend/src/app/(staff)/admin/profile/page.tsx`
- `Frontend/src/app/(staff)/admin/queue/page.tsx`
- `Frontend/src/app/(staff)/admin/roles/page.tsx`
- `Frontend/src/app/(staff)/admin/room-types/page.tsx`
- `Frontend/src/app/(staff)/admin/rooms/page.tsx`
- `Frontend/src/app/(staff)/admin/services/page.tsx`
- `Frontend/src/app/(staff)/admin/simulation/page.tsx`
- `Frontend/src/app/(staff)/admin/simulation/[runId]/page.tsx`
- `Frontend/src/app/(staff)/doctor/layout.tsx`
- `Frontend/src/app/(staff)/doctor/page.tsx`
- `Frontend/src/app/(staff)/doctor/profile/page.tsx`
- `Frontend/src/app/(staff)/login/page.tsx`
- `Frontend/src/app/(staff)/workspace-unavailable/page.tsx`
- `Frontend/src/app/api/backend/[...path]/route.ts`
- `Frontend/src/app/api/patient/backend/[...path]/route.ts`
- `Frontend/src/app/api/patient/session/route.ts`
- `Frontend/src/app/api/session/route.ts`
- `Frontend/src/app/layout.tsx`
- `Frontend/src/app/page.tsx`
- `Frontend/src/app/patient/(app)/layout.tsx`
- `Frontend/src/app/patient/(app)/page.tsx`
- `Frontend/src/app/patient/(app)/profile/page.tsx`
- `Frontend/src/app/patient/(app)/services/page.tsx`
- `Frontend/src/app/patient/(app)/services/[id]/page.tsx`
- `Frontend/src/app/patient/(app)/visits/page.tsx`
- `Frontend/src/app/patient/(app)/visits/[id]/page.tsx`
- `Frontend/src/app/patient/layout.tsx`
- `Frontend/src/app/patient/login/page.tsx`
- `Frontend/src/app/patient/manifest.webmanifest/route.ts`

## Test file inventory (not execution)

- `Backend/src/common/http/request-context.spec.ts`
- `Backend/src/common/security/auth-rate-limit.service.spec.ts`
- `Backend/src/common/utils/graph.util.spec.ts`
- `Backend/src/common/utils/redact-sensitive.util.spec.ts`
- `Backend/src/contract-harness/critical-staff-api.spec.ts`
- `Backend/src/contract-harness/isolated-database.guard.spec.ts`
- `Backend/src/contract-harness/staff-authorization-matrix.spec.ts`
- `Backend/src/modules/activity-log/activity-log.service.spec.ts`
- `Backend/src/modules/admin-queue/admin-queue.service.spec.ts`
- `Backend/src/modules/auth/auth.service.spec.ts`
- `Backend/src/modules/auth/guards/roles.guard.spec.ts`
- `Backend/src/modules/auth/strategies/token-version-strategies.spec.ts`
- `Backend/src/modules/check-in/check-in.phase0.spec.ts`
- `Backend/src/modules/check-in/check-in.service.spec.ts`
- `Backend/src/modules/doctor/doctor.service.spec.ts`
- `Backend/src/modules/doctor-assignments/doctor-assignments.service.spec.ts`
- `Backend/src/modules/patient-auth/firebase-phone-auth.service.spec.ts`
- `Backend/src/modules/patient-auth/patient-auth.service.spec.ts`
- `Backend/src/modules/patient-auth/utils/generate-otp.util.spec.ts`
- `Backend/src/modules/patients/patients.service.spec.ts`
- `Backend/src/modules/rbac/guards/permissions.guard.spec.ts`
- `Backend/src/modules/rbac/rbac.service.spec.ts`
- `Backend/src/modules/rooms/rooms.repository.spec.ts`
- `Backend/src/modules/routing/routing-engine.service.spec.ts`
- `Backend/src/modules/routing/strategies/routing-strategy.spec.ts`
- `Backend/src/modules/simulation/actors/patient-flow-e2e.spec.ts`
- `Backend/src/modules/simulation/actors/patient-flow-events.spec.ts`
- `Backend/src/modules/simulation/actors/patient-generator.spec.ts`
- `Backend/src/modules/simulation/ai-routing-lab/decision-diagnostics.spec.ts`
- `Backend/src/modules/simulation/ai-routing-lab/decision-page.spec.ts`
- `Backend/src/modules/simulation/ai-routing-lab/inference-worker.spec.ts`
- `Backend/src/modules/simulation/ai-routing-lab/lab-api.spec.ts`
- `Backend/src/modules/simulation/ai-routing-lab/lab-service.spec.ts`
- `Backend/src/modules/simulation/ai-routing-lab/lab.spec.ts`
- `Backend/src/modules/simulation/benchmark/benchmark-api.spec.ts`
- `Backend/src/modules/simulation/benchmark/benchmark-experiment.spec.ts`
- `Backend/src/modules/simulation/benchmark/benchmark.spec.ts`
- `Backend/src/modules/simulation/engine/concurrency-limiter.spec.ts`
- `Backend/src/modules/simulation/engine/event-scheduler.spec.ts`
- `Backend/src/modules/simulation/engine/rng.spec.ts`
- `Backend/src/modules/simulation/engine/simulation-clock.spec.ts`
- `Backend/src/modules/simulation/engine/simulation-engine.spec.ts`
- `Backend/src/modules/simulation/fixtures/simulation-fixtures.service.spec.ts`
- `Backend/src/modules/simulation/metrics/metrics-collector.spec.ts`
- `Backend/src/modules/simulation/metrics/outcome-diff.spec.ts`
- `Backend/src/modules/simulation/metrics/simulation-assertions.runner.spec.ts`
- `Backend/src/modules/simulation/metrics/simulation-assertions.spec.ts`
- `Backend/src/modules/simulation/metrics/simulation-event-buffer.spec.ts`
- `Backend/src/modules/simulation/orchestrator/simulation-room-state.spec.ts`
- `Backend/src/modules/simulation/orchestrator/simulation-service-time.spec.ts`
- `Backend/src/modules/simulation/prearrival-research/simulator.spec.ts`
- `Backend/src/modules/simulation/repositories/simulation-room-leases.repository.spec.ts`
- `Backend/src/modules/simulation/research-routing/candidate-observation-encoder.spec.ts`
- `Backend/src/modules/simulation/research-routing/counterfactual-replay.spec.ts`
- `Backend/src/modules/simulation/research-routing/enhanced-observable-features.spec.ts`
- `Backend/src/modules/simulation/research-routing/heuristic-routing.policy.spec.ts`
- `Backend/src/modules/simulation/research-routing/hospital-lookahead-planner.spec.ts`
- `Backend/src/modules/simulation/research-routing/queue-area-measurement.spec.ts`
- `Backend/src/modules/simulation/research-routing/replay-budget-estimator.spec.ts`
- `Backend/src/modules/simulation/research-routing/research-episode.spec.ts`
- `Backend/src/modules/simulation/research-routing/research-routing.spec.ts`
- `Backend/src/modules/simulation/research-routing/research-scenario-variant.spec.ts`
- `Backend/src/modules/simulation/simulation-enabled.guard.spec.ts`
- `Backend/src/modules/users/users.service.spec.ts`
- `Backend/src/modules/visits/visits.service.spec.ts`
- `Backend/src/prisma/avg-process-time-seconds.migration.spec.ts`
- `Backend/src/prisma/staff-permission-catalog.migration.spec.ts`
- `Backend/src/prisma/staff-roles.migration.spec.ts`
- `Frontend/tests/ai-lab-presentation.test.ts`
- `Frontend/tests/patient-pwa.test.mjs`
- `Frontend/tests/simulation-seconds.test.ts`
- `Frontend/tests/staff-workspace.test.ts`
- `Frontend/e2e/ai-routing-lab.spec.ts`
- `Frontend/e2e/simulation-benchmark.spec.ts`
- `Frontend/e2e/staff-access.spec.ts`
- `Frontend/e2e-pwa/patient-pwa.spec.ts`

## Relevant schema with original line numbers


```prisma
417: model Room {
418:   id Int @id @default(autoincrement())
419: 
420:   roomNumber String @unique @map("room_number")
421:   name       String
422: 
423:   // §11.5 — dùng riêng cho tie-break ETA bằng nhau / sắp xếp hiển thị.
424:   // Tách khỏi roomNumber (String) vì so sánh lexicographic trên "10" vs "2"
425:   // sẽ sai thứ tự trực quan.
426:   sortOrder Int @default(0) @map("sort_order")
427: 
428:   roomTypeId Int @map("room_type_id")
429: 
430:   // Thời gian xử lý trung bình override cho riêng phòng, tính bằng GIÂY.
431:   // NULL = kế thừa RoomType.avgProcessTime.
432:   avgProcessTime Int? @map("avg_process_time")
433: 
434:   status RoomStatus @default(ACTIVE)
435: 
436:   createdAt DateTime @default(now()) @map("created_at")
437:   updatedAt DateTime @updatedAt @map("updated_at")
438: 
439:   roomType RoomType @relation(fields: [roomTypeId], references: [id])
440: 
441:   devices           Device[]
442:   doctorAssignments DoctorAssignment[]
443:   runtime           RoomRuntime?
444:   visitAssignments  VisitAssignment[]
445:   queueEntries      RoomQueueEntry[]
446:   simulationLease   SimulationRoomLease?
447: 
448:   @@index([roomTypeId, status])
449:   @@index([status])
450:   @@index([roomTypeId, sortOrder])
451:   @@map("rooms")
452: }
```

```prisma
465: model RoomQueueEntry {
466:   id Int @id @default(autoincrement())
467: 
468:   roomId            Int @map("room_id")
469:   visitAssignmentId Int @unique @map("visit_assignment_id")
470: 
471:   position Float
472: 
473:   // Phân biệt entry sinh tự động (check-in QR) vs. do Admin can thiệp
474:   // thủ công — hỗ trợ trực tiếp yêu cầu giải trình ở §3.
475:   source QueueEntrySource @default(AUTO_CHECKIN)
476: 
477:   enqueuedAt DateTime @default(now()) @map("enqueued_at")
478: 
479:   room            Room            @relation(fields: [roomId], references: [id], onDelete: Cascade)
480:   visitAssignment VisitAssignment @relation(fields: [visitAssignmentId], references: [id], onDelete: Cascade)
481: 
482:   @@unique([roomId, position])
483:   @@index([roomId, enqueuedAt])
484:   @@map("room_queue_entries")
485: }
```

```prisma
494: model DoctorAssignment {
495:   id Int @id @default(autoincrement())
496: 
497:   doctorId String @map("doctor_id") @db.Char(36)
498:   roomId   Int    @map("room_id")
499: 
500:   startTime       DateTime  @map("start_time")
501:   endTime         DateTime? @map("end_time")
502:   // Bác sĩ chỉ xác nhận sau khi đã có mặt tại đúng phòng được Admin phân công.
503:   roomConfirmedAt DateTime? @map("room_confirmed_at")
504:   // Đang trực khi endTime == null. Bỏ isActive để tránh 2 nguồn sự thật.
505: 
506:   doctor User @relation(fields: [doctorId], references: [id], onDelete: Cascade)
507:   room   Room @relation(fields: [roomId], references: [id], onDelete: Cascade)
508: 
509:   @@index([doctorId, endTime])
510:   @@index([roomId, endTime])
511:   @@index([doctorId, startTime, endTime])
512:   @@map("doctor_assignments")
513: }
```

```prisma
515: model Device {
516:   id String @id @default(uuid()) @db.Char(36)
517: 
518:   code          String @unique
519:   name          String
520:   // Hash secret dùng để Android login lấy JWT — không lưu plaintext,
521:   // tương tự passwordHash của User (secretKey đóng vai trò như password).
522:   secretKeyHash String @map("secret_key_hash")
523: 
524:   roomId Int        @map("room_id")
525:   type   DeviceType
526: 
527:   status          DeviceStatus @default(ACTIVE)
528:   tokenVersion    Int          @default(0) @map("token_version")
529:   lastHeartbeatAt DateTime?    @map("last_heartbeat_at")
530:   appVersion      String?      @map("app_version")
531: 
532:   createdAt DateTime @default(now()) @map("created_at")
533:   updatedAt DateTime @updatedAt @map("updated_at")
534: 
535:   room Room @relation(fields: [roomId], references: [id], onDelete: Cascade)
536: 
537:   checkInLogs CheckInLog[]
538: 
539:   @@index([roomId])
540:   @@index([status])
541:   @@map("devices")
542: }
```

```prisma
550: model RoomRuntime {
551:   roomId Int @id @map("room_id")
552: 
553:   currentVisitAssignmentId Int? @unique @map("current_visit_assignment_id")
554: 
555:   // Optimistic locking để tránh race condition khi nhiều tiến trình routing
556:   // cùng cập nhật một RoomRuntime. Mọi update phải kèm điều kiện
557:   // WHERE version = :currentVersion và tăng version lên 1; nếu 0 row bị
558:   // ảnh hưởng thì coi là conflict và retry toàn bộ quyết định routing.
559:   version Int @default(0)
560: 
561:   updatedAt DateTime @updatedAt @map("updated_at")
562: 
563:   room                   Room             @relation(fields: [roomId], references: [id], onDelete: Cascade)
564:   currentVisitAssignment VisitAssignment? @relation(fields: [currentVisitAssignmentId], references: [id])
565: 
566:   // ETA không lưu ở đây — Routing Engine tính động khi cần.
567: 
568:   @@map("room_runtimes")
569: }
```

```prisma
642: model Visit {
643:   id String @id @default(uuid()) @db.Char(36)
644: 
645:   patientId String @map("patient_id") @db.Char(36)
646:   flowId    Int    @map("flow_id")
647: 
648:   status VisitStatus @default(CREATED)
649: 
650:   // [MỚI — Simulator Phase 0] Đánh dấu Visit tổng hợp, tách riêng khỏi
651:   // Patient.simulationRunId vì lý thuyết 1 Visit tổng hợp luôn thuộc 1 Patient
652:   // tổng hợp, nhưng lưu tường minh ở đây giúp teardown/lọc không cần join.
653:   simulationRunId String?        @map("simulation_run_id") @db.Char(36)
654:   simulationRun   SimulationRun? @relation(fields: [simulationRunId], references: [id], onDelete: Cascade)
655: 
656:   createdAt   DateTime  @default(now()) @map("created_at")
657:   updatedAt   DateTime  @updatedAt @map("updated_at")
658:   startedAt   DateTime? @map("started_at")
659:   completedAt DateTime? @map("completed_at")
660:   cancelledAt DateTime? @map("cancelled_at")
661: 
662:   patient Patient @relation(fields: [patientId], references: [id])
663:   flow    Flow    @relation(fields: [flowId], references: [id])
664: 
665:   steps VisitStep[]
666: 
667:   @@index([patientId])
668:   @@index([status])
669:   @@index([simulationRunId])
670:   @@map("visits")
671: }
```

```prisma
682: model VisitStep {
683:   id Int @id @default(autoincrement())
684: 
685:   visitId    String  @map("visit_id") @db.Char(36)
686:   flowStepId Int?    @map("flow_step_id")
687:   isAdHoc    Boolean @default(false) @map("is_ad_hoc")
688: 
689:   // Giữ lại roomTypeId (thay vì suy ra qua flowStep) vì bác sĩ được phép
690:   // đổi loại phòng khám giữa chừng (vd chuyển từ X-Quang sang MRI), và vì
691:   // bước ad-hoc không có flowStep để suy ra.
692:   roomTypeId Int @map("room_type_id")
693: 
694:   status       VisitStepStatus @default(LOCKED)
695:   displayOrder Int             @map("display_order")
696:   isOptional   Boolean         @map("is_optional")
697: 
698:   createdAt   DateTime  @default(now()) @map("created_at")
699:   updatedAt   DateTime  @updatedAt @map("updated_at")
700:   completedAt DateTime? @map("completed_at")
701: 
702:   visit    Visit     @relation(fields: [visitId], references: [id], onDelete: Cascade)
703:   flowStep FlowStep? @relation(fields: [flowStepId], references: [id])
704:   roomType RoomType  @relation(fields: [roomTypeId], references: [id])
705: 
706:   dependencies VisitStepDependency[] @relation("VisitDependencyTarget")
707:   requiredBy   VisitStepDependency[] @relation("VisitDependencySource")
708: 
709:   assignments  VisitAssignment[]
710:   routingQueue RoutingQueue?
711: 
712:   @@index([visitId, status])
713:   @@index([roomTypeId, status])
714:   @@map("visit_steps")
715: }
```

```prisma
718: model VisitStepDependency {
719:   stepId         Int @map("step_id")
720:   requiredStepId Int @map("required_step_id")
721: 
722:   step VisitStep @relation("VisitDependencyTarget", fields: [stepId], references: [id], onDelete: Cascade)
723: 
724:   requiredStep VisitStep @relation("VisitDependencySource", fields: [requiredStepId], references: [id], onDelete: Cascade)
725: 
726:   @@id([stepId, requiredStepId])
727:   @@map("visit_step_dependencies")
728: }
```

```prisma
730: model VisitAssignment {
731:   id Int @id @default(autoincrement())
732: 
733:   visitStepId Int     @map("visit_step_id")
734:   roomId      Int     @map("room_id")
735:   doctorId    String? @map("doctor_id") @db.Char(36)
736: 
737:   status AssignmentStatus @default(WAITING)
738: 
739:   // Chỉ có giá trị khi status = CANCELLED — phân biệt no-show, rời hàng tự
740:   // nguyện, can thiệp thủ công, lỗi hệ thống (§11.1, §11.4).
741:   cancelReason CancelReason? @map("cancel_reason")
742: 
743:   assignedAt  DateTime  @default(now()) @map("assigned_at")
744:   checkedInAt DateTime? @map("checked_in_at")
745:   startedAt   DateTime? @map("started_at")
746:   completedAt DateTime? @map("completed_at")
747:   cancelledAt DateTime? @map("cancelled_at")
748: 
749:   // Lịch sử điều phối lại (Room101 -> Room102 -> Room105...)
750:   reroutedFromId Int? @map("rerouted_from_id")
751: 
752:   visitStep VisitStep @relation(fields: [visitStepId], references: [id], onDelete: Cascade)
753:   room      Room      @relation(fields: [roomId], references: [id])
754:   doctor    User?     @relation(fields: [doctorId], references: [id])
755: 
756:   reroutedFrom VisitAssignment?  @relation("AssignmentReroute", fields: [reroutedFromId], references: [id])
757:   reroutedTo   VisitAssignment[] @relation("AssignmentReroute")
758: 
759:   qrToken     VisitToken?
760:   checkInLogs CheckInLog[]
761:   roomRuntime RoomRuntime?
762:   queueEntry  RoomQueueEntry?
763: 
764:   @@index([roomId, status])
765:   @@index([doctorId, status])
766:   @@index([visitStepId])
767:   @@map("visit_assignments")
768: }
```

```prisma
770: model VisitToken {
771:   id String @id @default(uuid()) @db.Char(36)
772: 
773:   visitAssignmentId Int    @unique @map("visit_assignment_id")
774:   token             String @unique
775: 
776:   expiresAt DateTime  @map("expires_at")
777:   usedAt    DateTime? @map("used_at")
778: 
779:   createdAt DateTime @default(now()) @map("created_at")
780: 
781:   visitAssignment VisitAssignment @relation(fields: [visitAssignmentId], references: [id], onDelete: Cascade)
782: 
783:   @@index([expiresAt])
784:   @@map("visit_tokens")
785: }
```

```prisma
787: model CheckInLog {
788:   id BigInt @id @default(autoincrement())
789: 
790:   visitAssignmentId Int     @map("visit_assignment_id")
791:   deviceId          String? @map("device_id") @db.Char(36)
792: 
793:   scannedAt    DateTime @default(now()) @map("scanned_at")
794:   success      Boolean  @default(true)
795:   errorMessage String?  @map("error_message")
796: 
797:   visitAssignment VisitAssignment @relation(fields: [visitAssignmentId], references: [id], onDelete: Cascade)
798:   device          Device?         @relation(fields: [deviceId], references: [id])
799: 
800:   @@index([visitAssignmentId])
801:   @@index([deviceId])
802:   @@map("check_in_logs")
803: }
```

```prisma
805: model RoutingQueue {
806:   visitStepId Int @id @map("visit_step_id")
807: 
808:   status RoutingStatus @default(PENDING)
809: 
810:   retryCount Int @default(0) @map("retry_count")
811: 
812:   enqueueAt    DateTime  @default(now()) @map("enqueue_at")
813:   processingAt DateTime? @map("processing_at")
814:   lastError    String?   @map("last_error")
815: 
816:   visitStep VisitStep @relation(fields: [visitStepId], references: [id], onDelete: Cascade)
817: 
818:   @@index([status])
819:   @@map("routing_queues")
820: }
```

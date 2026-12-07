# Current schema extract

VERIFIED FROM SCHEMA; captured 2026-11-30, no database queried. Source: Backend/prisma/schema.prisma.

## VisitStatus (line 51)

```prisma
enum VisitStatus {
  CREATED
  WAITING
  IN_PROGRESS
  COMPLETED
  CANCELLED
}
```

## VisitStepStatus (line 68)

```prisma
enum VisitStepStatus {
  LOCKED // Chưa đủ dependency
  READY // Được phép điều phối
  ASSIGNED // Đã gán phòng
  CHECKED_IN // Đã quét QR
  IN_PROGRESS // Bác sĩ bắt đầu khám
  COMPLETED
  SKIPPED
  CANCELLED
}
```

## AssignmentStatus (line 79)

```prisma
enum AssignmentStatus {
  WAITING
  CHECKED_IN
  IN_PROGRESS
  COMPLETED
  CANCELLED
}
```

## RoutingStatus (line 87)

```prisma
enum RoutingStatus {
  PENDING
  PROCESSING
  FAILED
}
```

## CancelReason (line 94)

```prisma
enum CancelReason {
  PATIENT_LEFT // §11.4 — bệnh nhân chủ động rời hàng đợi
  NO_SHOW_TIMEOUT // §11.1 — hết hạn VisitToken/VisitAssignment mà chưa check-in
  ADMIN_INTERVENTION // Admin/lễ tân huỷ thủ công
  SYSTEM_ERROR
}
```

## Visit (line 642)

```prisma
model Visit {
  id String @id @default(uuid()) @db.Char(36)

  patientId String @map("patient_id") @db.Char(36)
  flowId    Int    @map("flow_id")

  status VisitStatus @default(CREATED)

  // [MỚI — Simulator Phase 0] Đánh dấu Visit tổng hợp, tách riêng khỏi
  // Patient.simulationRunId vì lý thuyết 1 Visit tổng hợp luôn thuộc 1 Patient
  // tổng hợp, nhưng lưu tường minh ở đây giúp teardown/lọc không cần join.
  simulationRunId String?        @map("simulation_run_id") @db.Char(36)
  simulationRun   SimulationRun? @relation(fields: [simulationRunId], references: [id], onDelete: Cascade)

  createdAt   DateTime  @default(now()) @map("created_at")
  updatedAt   DateTime  @updatedAt @map("updated_at")
  startedAt   DateTime? @map("started_at")
  completedAt DateTime? @map("completed_at")
  cancelledAt DateTime? @map("cancelled_at")

  patient Patient @relation(fields: [patientId], references: [id])
  flow    Flow    @relation(fields: [flowId], references: [id])

  steps VisitStep[]

  @@index([patientId])
  @@index([status])
  @@index([simulationRunId])
  @@map("visits")
}
```

## VisitStep (line 682)

```prisma
model VisitStep {
  id Int @id @default(autoincrement())

  visitId    String  @map("visit_id") @db.Char(36)
  flowStepId Int?    @map("flow_step_id")
  isAdHoc    Boolean @default(false) @map("is_ad_hoc")

  // Giữ lại roomTypeId (thay vì suy ra qua flowStep) vì bác sĩ được phép
  // đổi loại phòng khám giữa chừng (vd chuyển từ X-Quang sang MRI), và vì
  // bước ad-hoc không có flowStep để suy ra.
  roomTypeId Int @map("room_type_id")

  status       VisitStepStatus @default(LOCKED)
  displayOrder Int             @map("display_order")
  isOptional   Boolean         @map("is_optional")

  createdAt   DateTime  @default(now()) @map("created_at")
  updatedAt   DateTime  @updatedAt @map("updated_at")
  completedAt DateTime? @map("completed_at")

  visit    Visit     @relation(fields: [visitId], references: [id], onDelete: Cascade)
  flowStep FlowStep? @relation(fields: [flowStepId], references: [id])
  roomType RoomType  @relation(fields: [roomTypeId], references: [id])

  dependencies VisitStepDependency[] @relation("VisitDependencyTarget")
  requiredBy   VisitStepDependency[] @relation("VisitDependencySource")

  assignments  VisitAssignment[]
  routingQueue RoutingQueue?

  @@index([visitId, status])
  @@index([roomTypeId, status])
  @@map("visit_steps")
}
```

## VisitStepDependency (line 718)

```prisma
model VisitStepDependency {
  stepId         Int @map("step_id")
  requiredStepId Int @map("required_step_id")

  step VisitStep @relation("VisitDependencyTarget", fields: [stepId], references: [id], onDelete: Cascade)

  requiredStep VisitStep @relation("VisitDependencySource", fields: [requiredStepId], references: [id], onDelete: Cascade)

  @@id([stepId, requiredStepId])
  @@map("visit_step_dependencies")
}
```

## VisitAssignment (line 730)

```prisma
model VisitAssignment {
  id Int @id @default(autoincrement())

  visitStepId Int     @map("visit_step_id")
  roomId      Int     @map("room_id")
  doctorId    String? @map("doctor_id") @db.Char(36)

  status AssignmentStatus @default(WAITING)

  // Chỉ có giá trị khi status = CANCELLED — phân biệt no-show, rời hàng tự
  // nguyện, can thiệp thủ công, lỗi hệ thống (§11.1, §11.4).
  cancelReason CancelReason? @map("cancel_reason")

  assignedAt  DateTime  @default(now()) @map("assigned_at")
  checkedInAt DateTime? @map("checked_in_at")
  startedAt   DateTime? @map("started_at")
  completedAt DateTime? @map("completed_at")
  cancelledAt DateTime? @map("cancelled_at")

  // Lịch sử điều phối lại (Room101 -> Room102 -> Room105...)
  reroutedFromId Int? @map("rerouted_from_id")

  visitStep VisitStep @relation(fields: [visitStepId], references: [id], onDelete: Cascade)
  room      Room      @relation(fields: [roomId], references: [id])
  doctor    User?     @relation(fields: [doctorId], references: [id])

  reroutedFrom VisitAssignment?  @relation("AssignmentReroute", fields: [reroutedFromId], references: [id])
  reroutedTo   VisitAssignment[] @relation("AssignmentReroute")

  qrToken     VisitToken?
  checkInLogs CheckInLog[]
  roomRuntime RoomRuntime?
  queueEntry  RoomQueueEntry?

  @@index([roomId, status])
  @@index([doctorId, status])
  @@index([visitStepId])
  @@map("visit_assignments")
}
```

## VisitToken (line 770)

```prisma
model VisitToken {
  id String @id @default(uuid()) @db.Char(36)

  visitAssignmentId Int    @unique @map("visit_assignment_id")
  token             String @unique

  expiresAt DateTime  @map("expires_at")
  usedAt    DateTime? @map("used_at")

  createdAt DateTime @default(now()) @map("created_at")

  visitAssignment VisitAssignment @relation(fields: [visitAssignmentId], references: [id], onDelete: Cascade)

  @@index([expiresAt])
  @@map("visit_tokens")
}
```

## RoomQueueEntry (line 465)

```prisma
model RoomQueueEntry {
  id Int @id @default(autoincrement())

  roomId            Int @map("room_id")
  visitAssignmentId Int @unique @map("visit_assignment_id")

  position Float

  // Phân biệt entry sinh tự động (check-in QR) vs. do Admin can thiệp
  // thủ công — hỗ trợ trực tiếp yêu cầu giải trình ở §3.
  source QueueEntrySource @default(AUTO_CHECKIN)

  enqueuedAt DateTime @default(now()) @map("enqueued_at")

  room            Room            @relation(fields: [roomId], references: [id], onDelete: Cascade)
  visitAssignment VisitAssignment @relation(fields: [visitAssignmentId], references: [id], onDelete: Cascade)

  @@unique([roomId, position])
  @@index([roomId, enqueuedAt])
  @@map("room_queue_entries")
}
```

## RoomRuntime (line 550)

```prisma
model RoomRuntime {
  roomId Int @id @map("room_id")

  currentVisitAssignmentId Int? @unique @map("current_visit_assignment_id")

  // Optimistic locking để tránh race condition khi nhiều tiến trình routing
  // cùng cập nhật một RoomRuntime. Mọi update phải kèm điều kiện
  // WHERE version = :currentVersion và tăng version lên 1; nếu 0 row bị
  // ảnh hưởng thì coi là conflict và retry toàn bộ quyết định routing.
  version Int @default(0)

  updatedAt DateTime @updatedAt @map("updated_at")

  room                   Room             @relation(fields: [roomId], references: [id], onDelete: Cascade)
  currentVisitAssignment VisitAssignment? @relation(fields: [currentVisitAssignmentId], references: [id])

  // ETA không lưu ở đây — Routing Engine tính động khi cần.

  @@map("room_runtimes")
}
```

## RoutingQueue (line 805)

```prisma
model RoutingQueue {
  visitStepId Int @id @map("visit_step_id")

  status RoutingStatus @default(PENDING)

  retryCount Int @default(0) @map("retry_count")

  enqueueAt    DateTime  @default(now()) @map("enqueue_at")
  processingAt DateTime? @map("processing_at")
  lastError    String?   @map("last_error")

  visitStep VisitStep @relation(fields: [visitStepId], references: [id], onDelete: Cascade)

  @@index([status])
  @@map("routing_queues")
}
```

## CheckInLog (line 787)

```prisma
model CheckInLog {
  id BigInt @id @default(autoincrement())

  visitAssignmentId Int     @map("visit_assignment_id")
  deviceId          String? @map("device_id") @db.Char(36)

  scannedAt    DateTime @default(now()) @map("scanned_at")
  success      Boolean  @default(true)
  errorMessage String?  @map("error_message")

  visitAssignment VisitAssignment @relation(fields: [visitAssignmentId], references: [id], onDelete: Cascade)
  device          Device?         @relation(fields: [deviceId], references: [id])

  @@index([visitAssignmentId])
  @@index([deviceId])
  @@map("check_in_logs")
}
```

## ActivityLog (line 826)

```prisma
model ActivityLog {
  id BigInt @id @default(autoincrement())

  userId String? @map("user_id") @db.Char(36)

  action   String
  entity   String
  entityId String @map("entity_id")

  ipAddress String? @map("ip_address")
  userAgent String? @map("user_agent")

  metadata Json?

  createdAt DateTime @default(now()) @map("created_at")

  user User? @relation(fields: [userId], references: [id])

  @@index([entity, entityId])
  @@index([userId])
  @@map("activity_logs")
}
```

## Patient (line 354)

```prisma
model Patient {
  id String @id @default(uuid()) @db.Char(36)

  phone    String    @unique
  fullName String    @map("full_name")
  gender   Gender?
  birthday DateTime?

  email            String?
  address          String?
  identityNumber   String? @map("identity_number")
  emergencyContact String? @map("emergency_contact")

  patientTypeId Int @map("patient_type_id")

  tokenVersion Int @default(0) @map("token_version")

  // [MỚI — Simulator Phase 0] Chỉ set khi đây là bệnh nhân tổng hợp (synthetic)
  // do Admin Patient Flow Simulator sinh ra. NULL với mọi bệnh nhân thật.
  // Xoá SimulationRun sẽ cascade xoá toàn bộ Patient tổng hợp thuộc run đó.
  simulationRunId String?        @map("simulation_run_id") @db.Char(36)
  simulationRun   SimulationRun? @relation(fields: [simulationRunId], references: [id], onDelete: Cascade)

  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  patientType PatientType @relation(fields: [patientTypeId], references: [id])

  visits   Visit[]
  otps     PatientOtp[]
  sessions PatientSession[]

  @@index([phone])
  @@index([patientTypeId])
  @@index([simulationRunId])
  @@map("patients")
}
```

## User (line 138)

```prisma
model User {
  id String @id @default(uuid()) @db.Char(36)

  email        String @unique
  passwordHash String @map("password_hash")

  role   UserRole
  status UserStatus @default(ACTIVE)

  // Tăng mỗi khi khoá/mở khoá, đổi mật khẩu hoặc đăng xuất để mọi access
  // token đã cấp trước đó mất hiệu lực ngay ở lần request kế tiếp.
  tokenVersion Int @default(0) @map("token_version")

  lastLoginAt DateTime? @map("last_login_at")

  createdAt DateTime  @default(now()) @map("created_at")
  updatedAt DateTime  @updatedAt @map("updated_at")
  deletedAt DateTime? @map("deleted_at")

  profile       UserProfile?
  refreshTokens RefreshToken[]

  doctorAssignments DoctorAssignment[]
  visitAssignments  VisitAssignment[]
  activityLogs      ActivityLog[]
  roleAssignments   UserRoleAssignment[] @relation("AssignedUserRoles")
  assignedRoles     UserRoleAssignment[] @relation("RoleAssignedBy")

  @@index([role])
  @@index([status])
  @@map("users")
}
```

## Role (line 171)

```prisma
model Role {
  id Int @id @default(autoincrement())

  code        String  @unique
  name        String
  description String?
  isSystem    Boolean @default(false) @map("is_system")

  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  permissions RolePermission[]
  assignments UserRoleAssignment[]

  @@map("roles")
}
```

## Permission (line 188)

```prisma
model Permission {
  id Int @id @default(autoincrement())

  code        String  @unique
  name        String
  description String?

  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  roles RolePermission[]

  @@map("permissions")
}
```

## RolePermission (line 203)

```prisma
model RolePermission {
  roleId       Int @map("role_id")
  permissionId Int @map("permission_id")

  createdAt DateTime @default(now()) @map("created_at")

  role       Role       @relation(fields: [roleId], references: [id], onDelete: Cascade)
  permission Permission @relation(fields: [permissionId], references: [id], onDelete: Cascade)

  @@id([roleId, permissionId])
  @@index([permissionId])
  @@map("role_permissions")
}
```

## UserRoleAssignment (line 217)

```prisma
model UserRoleAssignment {
  userId String @map("user_id") @db.Char(36)
  roleId Int    @map("role_id")

  assignedById String?  @map("assigned_by_id") @db.Char(36)
  assignedAt   DateTime @default(now()) @map("assigned_at")

  user       User  @relation("AssignedUserRoles", fields: [userId], references: [id], onDelete: Cascade)
  role       Role  @relation(fields: [roleId], references: [id], onDelete: Restrict)
  assignedBy User? @relation("RoleAssignedBy", fields: [assignedById], references: [id], onDelete: SetNull)

  @@id([userId, roleId])
  @@index([roleId])
  @@index([assignedById])
  @@map("user_role_assignments")
}
```

## Device (line 515)

```prisma
model Device {
  id String @id @default(uuid()) @db.Char(36)

  code          String @unique
  name          String
  // Hash secret dùng để Android login lấy JWT — không lưu plaintext,
  // tương tự passwordHash của User (secretKey đóng vai trò như password).
  secretKeyHash String @map("secret_key_hash")

  roomId Int        @map("room_id")
  type   DeviceType

  status          DeviceStatus @default(ACTIVE)
  tokenVersion    Int          @default(0) @map("token_version")
  lastHeartbeatAt DateTime?    @map("last_heartbeat_at")
  appVersion      String?      @map("app_version")

  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  room Room @relation(fields: [roomId], references: [id], onDelete: Cascade)

  checkInLogs CheckInLog[]

  @@index([roomId])
  @@index([status])
  @@map("devices")
}
```

## DoctorAssignment (line 494)

```prisma
model DoctorAssignment {
  id Int @id @default(autoincrement())

  doctorId String @map("doctor_id") @db.Char(36)
  roomId   Int    @map("room_id")

  startTime       DateTime  @map("start_time")
  endTime         DateTime? @map("end_time")
  // Bác sĩ chỉ xác nhận sau khi đã có mặt tại đúng phòng được Admin phân công.
  roomConfirmedAt DateTime? @map("room_confirmed_at")
  // Đang trực khi endTime == null. Bỏ isActive để tránh 2 nguồn sự thật.

  doctor User @relation(fields: [doctorId], references: [id], onDelete: Cascade)
  room   Room @relation(fields: [roomId], references: [id], onDelete: Cascade)

  @@index([doctorId, endTime])
  @@index([roomId, endTime])
  @@index([doctorId, startTime, endTime])
  @@map("doctor_assignments")
}
```

## SimulationRun (line 860)

```prisma
model SimulationRun {
  id   String @id @default(uuid()) @db.Char(36)
  name String

  status SimulationRunStatus @default(PENDING)
  mode   SimulationMode

  seed Int

  // Toàn bộ ScenarioConfig (JSON) — xem kiểu ScenarioConfig trong
  // docs/simulator-architecture.md §3.3. Lưu nguyên vẹn để có thể replay.
  config Json

  startedAt    DateTime? @map("started_at")
  finishedAt   DateTime? @map("finished_at")
  simEndTimeMs Int?      @map("sim_end_time_ms")

  // Snapshot metrics cuối cùng (đông cứng khi run kết thúc) — xem §10.
  summary Json?

  // ID của các fixture KHÔNG có quan hệ FK trực tiếp tới SimulationRun
  // (User bác sĩ tổng hợp, Device QR tổng hợp, DoctorAssignment ca trực tổng
  // hợp) — Patient/Visit tổng hợp thì dùng simulationRunId + cascade delete,
  // xem field bên dưới. Hình dạng gợi ý:
  // { doctorUserIds: string[], deviceIds: string[], doctorAssignmentIds: number[] }
  fixtureIds Json? @map("fixture_ids")

  createdBy String?  @map("created_by") @db.Char(36)
  createdAt DateTime @default(now()) @map("created_at")

  patients   Patient[]
  visits     Visit[]
  events     SimulationEvent[]
  violations SimulationViolation[]
  decisions  RoutingDecision[]
  roomLeases SimulationRoomLease[]

  @@index([status])
  @@index([createdBy])
  @@map("simulation_runs")
}
```

## SimulationRoomLease (line 991)

```prisma
model SimulationRoomLease {
  roomId Int    @id @map("room_id")
  runId  String @map("run_id") @db.Char(36)

  acquiredAt DateTime @default(now()) @map("acquired_at")

  room Room          @relation(fields: [roomId], references: [id], onDelete: Cascade)
  run  SimulationRun @relation(fields: [runId], references: [id], onDelete: Cascade)

  @@index([runId])
  @@map("simulation_room_leases")
}
```

# HospitalManagement — Backend

Backend NestJS + Prisma + MySQL cho hệ thống tối ưu luồng khám chữa bệnh (patient flow / queue routing).

## Cấu trúc
```
src/
  common/          # decorators (@Public), filters, interceptors,
                   # middleware (request id), security (redaction), utils (graph/DAG), websocket
  config/          # configuration.ts + validation.schema.ts (Joi — dừng khi thiếu env bắt buộc)
  prisma/          # PrismaService + transaction() (Unit of Work)
  contract-harness/# kiểm thử hợp đồng API Staff và ma trận phân quyền
  modules/
    auth/                # phiên Staff (/api/v1/auth/sessions) + endpoint /auth tương thích
    rbac/                # role, permission, PermissionsGuard, quản lý vai trò Staff
    users/               # Admin quản lý Doctor, hồ sơ cá nhân, đổi mật khẩu
    patient-auth/        # Firebase Phone Authentication -> phiên Patient (JWT riêng)
    patients/            # hồ sơ Patient, quản trị Patient
    device-auth/ devices/# thiết bị quét QR và token thiết bị
    room-types/ rooms/   # loại phòng, phòng vật lý, trạng thái runtime
    doctor-assignments/  # phân công bác sĩ trực phòng
    doctor/              # workspace bác sĩ: xác nhận phòng, hàng đợi, bắt đầu/hoàn tất khám
    flows/               # quy trình khám dạng DAG (Flow/FlowStep/FlowDependency)
    patient-types/       # loại bệnh nhân
    visits/              # Visit + VisitStep runtime, vòng đời lượt khám
    routing/             # Routing Engine và các routing strategy
    check-in/            # check-in bằng QR, hàng đợi phòng
    admin-queue/         # Admin theo dõi/điều chỉnh hàng đợi toàn viện
    realtime/            # Socket.IO gateway cho Admin/Doctor/Patient
    activity-log/        # audit log
    health/              # /health/live, /health/ready
    simulation/          # Admin Patient Flow Simulator + AI Routing Lab (tắt mặc định)
prisma/
  schema.prisma    # domain: Auth/RBAC, Patient, Room, Flow (DAG), Visit runtime, Routing, Audit, Simulation
  migrations/      # migration SQL theo thứ tự thời gian
  seed.ts          # dữ liệu khởi tạo (idempotent) — xem mục 4
scripts/           # database safety, contract generation, system test
```

### Response format
Mỗi response thành công đi qua `TransformInterceptor`:
```json
{ "success": true, "statusCode": 200, "requestId": "...", "timestamp": "...", "data": { ... } }
```
Mỗi lỗi đi qua `AllExceptionsFilter`:
```json
{ "success": false, "statusCode": 404, "requestId": "...", "path": "/users/doctors/xxx", "timestamp": "...", "message": "..." }
```

### Health check
```
GET /health/live   → process liveness, không phụ thuộc database
GET /health/ready  → readiness có kiểm tra MySQL
GET /health        → alias tương thích của readiness
```

### Swagger / test API
Chạy `npm run start:dev` xong, mở trình duyệt:
```
http://localhost:3000/docs
```
Có nút **Authorize** (góc trên phải) để dán `accessToken` — sau đó test được tất cả route cần JWT ngay trên UI, không cần curl/Postman. Swagger mặc định tắt khi `NODE_ENV=production`; chỉ bật có chủ đích bằng `SWAGGER_ENABLED=true` sau reverse-proxy/VPN access control.

### Validation bằng Zod
Toàn bộ DTO dùng `zod` schema + `createZodDto` (thư viện `nestjs-zod`), KHÔNG còn dùng `class-validator`/`class-transformer`:
```ts
export const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
}).strict();          // .strict() = lỗi 400 nếu client gửi field lạ

export class LoginDto extends createZodDto(LoginSchema) {}
```
- `ZodValidationPipe` đăng ký global qua `APP_PIPE` trong `app.module.ts` — mọi `@Body()`/`@Query()`/`@Param()` khai kiểu là 1 zod DTO sẽ tự động được validate.
- Swagger tự sinh schema trực tiếp từ zod schema nhờ `patchNestJsSwagger()` gọi trong `main.ts` — **không cần** viết `@ApiProperty()` thủ công cho từng field.
- Lỗi validate trả về mảng chi tiết theo field (`AllExceptionsFilter` đã xử lý riêng `ZodValidationException`):
```json
{
  "success": false,
  "statusCode": 400,
  "message": ["password: String must contain at least 8 character(s)"]
}
```
- `birthday` dùng `z.coerce.date()` — tự parse chuỗi từ client thành `Date`, service không cần tự gọi `new Date(...)` nữa.

## 1. Cài đặt

```powershell
npm install
```

## 2. Cấu hình database + JWT

Repository không chứa file môi trường mẫu. Tạo file `Backend/.env` (đã được `.gitignore` loại trừ — **không commit**) với các biến dưới đây. Giá trị cấu hình được kiểm tra khi khởi động trong `src/config/validation.schema.ts`; thiếu biến bắt buộc thì app dừng ngay.

Bắt buộc:

| Biến | Mục đích |
|---|---|
| `DATABASE_URL` | Chuỗi kết nối MySQL, dạng `mysql://USER:PASSWORD@HOST:PORT/DATABASE` |
| `JWT_ACCESS_SECRET` | Khoá ký access token Staff (≥ 16 ký tự, ngẫu nhiên) |
| `JWT_REFRESH_SECRET` | Khoá ký refresh token Staff (≥ 16 ký tự, khác các khoá khác) |
| `JWT_PATIENT_ACCESS_SECRET` | Khoá ký access token Patient (≥ 16 ký tự) |
| `JWT_PATIENT_REFRESH_SECRET` | Khoá ký refresh token Patient (≥ 16 ký tự) |
| `JWT_DEVICE_ACCESS_SECRET` | Khoá ký token thiết bị quét QR (≥ 16 ký tự) |
| `CORS_ORIGINS` | Danh sách origin frontend, phân tách bằng dấu phẩy, không dùng `*` (bắt buộc khi `NODE_ENV=production`) |

Tuỳ chọn (có giá trị mặc định):

| Biến | Mục đích | Mặc định |
|---|---|---|
| `NODE_ENV` | `development` \| `production` \| `test` | `development` |
| `PORT` | Cổng HTTP của API | `3000` |
| `SWAGGER_ENABLED` | Bật Swagger UI tại `/docs` | `true` (dev), `false` (production) |
| `JWT_ACCESS_EXPIRES_IN` / `JWT_REFRESH_EXPIRES_IN` | Thời hạn token Staff | `15m` / `7d` |
| `JWT_PATIENT_ACCESS_EXPIRES_IN` / `JWT_PATIENT_REFRESH_EXPIRES_IN` | Thời hạn token Patient | `30m` / `30d` |
| `JWT_DEVICE_ACCESS_EXPIRES_IN` | Thời hạn token thiết bị | `12h` |
| `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` | Service account Firebase Admin để xác minh đăng nhập Patient bằng số điện thoại (`CLIENT_EMAIL` và `PRIVATE_KEY` phải đi cùng nhau) | — |
| `OTP_LENGTH`, `OTP_EXPIRES_IN_SECONDS`, `OTP_RESEND_COOLDOWN_SECONDS`, `OTP_MAX_ATTEMPTS` | Chính sách OTP | `6`, `300`, `60`, `5` |
| `AUTH_RATE_LIMIT_ENABLED` | Giới hạn tần suất đăng nhập | `true` |
| `AUDIT_RETENTION_DAYS` | Số ngày lưu audit log (≥ 365) | `2555` |
| `ROUTING_QR_EXPIRES_IN_SECONDS`, `ROUTING_MAX_RETRY_ATTEMPTS` | Thời hạn QR token và số lần thử lại khi phân phòng | `1800`, `5` |
| `ROUTING_STRATEGY` | Chiến lược chọn phòng | `MIN_ESTIMATED_WAITING_TIME` |
| `SIMULATION_ENABLED` | Bật API mô phỏng — **chỉ** dùng với database dành riêng cho mô phỏng | `false` |
| `SEED_ADMIN_EMAIL` | Email tài khoản Admin đầu tiên do `npm run prisma:seed` tạo | `admin@hospital.local` |
| `SEED_ADMIN_PASSWORD`, `SEED_DOCTOR_PASSWORD`, `SEED_SCANNER_SECRET` | Mật khẩu Admin, mật khẩu các tài khoản Doctor demo và secret của các thiết bị quét QR do seed tạo. **Bắt buộc khi chạy seed**, ≥ 12 ký tự, không có giá trị mặc định | — |

Chỉ dùng cho Docker Compose: `MYSQL_ROOT_PASSWORD`, `MYSQL_DATABASE`, `MYSQL_USER`, `MYSQL_PASSWORD`, `DATABASE_URL_DOCKER` (chuỗi kết nối tới host `mysql` bên trong mạng Compose).

Tạo khoá ngẫu nhiên, ví dụ: `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`.

Tạo database trước (nếu chưa có), chạy trong MySQL client:
```sql
CREATE DATABASE hospital_management CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

## 3. Migration + generate Prisma Client

```powershell
npm run prisma:generate
npm run prisma:migrate:deploy   # áp dụng các migration có sẵn
```

Khi phát triển và cần tạo migration mới: `npm run prisma:migrate` (`prisma migrate dev`) — chỉ dùng trên database phát triển.

## 4. Seed dữ liệu khởi tạo

Không có endpoint đăng ký Admin, nên cần seed trước khi dùng:

```powershell
npm run prisma:seed
```

Seed idempotent (chạy lại nhiều lần không tạo trùng) và tạo: tài khoản Admin đầu tiên, PatientType mặc định, các RoomType/Room vật lý, tài khoản Doctor và phân công trực phòng, thiết bị quét QR, các dịch vụ khám mẫu. Mỗi tài khoản Staff được gán role RBAC tương ứng (`ADMIN`/`DOCTOR`) để quyền theo permission có hiệu lực.

Seed không chứa credential mặc định: phải đặt `SEED_ADMIN_PASSWORD`, `SEED_DOCTOR_PASSWORD` và `SEED_SCANNER_SECRET` (mỗi giá trị ≥ 12 ký tự, sinh ngẫu nhiên — xem lệnh tạo khoá ở mục 2). Seed dừng trước khi ghi dữ liệu nếu thiếu biến, giá trị quá ngắn hoặc trùng credential demo từng được công bố trong các phiên bản trước của repository. Credential không được ghi ra log.

Seed chỉ **tạo** tài khoản/thiết bị chưa tồn tại; chạy lại không đổi mật khẩu hay secret của bản ghi đã có. Để thay credential trên database đã seed: đổi mật khẩu qua `POST /users/me/change-password` (hoặc trang hồ sơ) và cấp secret thiết bị mới qua `POST /devices/:id/regenerate-secret`. **Chỉ chạy seed trên database phát triển/demo.**

## 5. Chạy server

```powershell
npm run start:dev
```

## 6. Cơ chế xác thực và phân quyền Staff

- **Phiên Staff**: `POST /api/v1/auth/sessions` (đăng nhập), `POST /api/v1/auth/sessions/refresh`, `GET|DELETE /api/v1/auth/sessions/current`, quản lý các phiên đang hoạt động. Frontend gọi các endpoint này qua BFF và lưu token trong cookie httpOnly — trình duyệt không đọc được token. Endpoint `/auth/login|refresh|logout` được giữ để tương thích.
- **Global guard** (`app.module.ts`): `JwtAuthGuard` → `RolesGuard` → `PermissionsGuard`. Mọi route mặc định yêu cầu JWT hợp lệ; route công khai gắn `@Public()`.
- **RBAC**: `@Roles(...)` giới hạn theo vai trò; `@Permissions(...)` (module `rbac`) kiểm tra permission qua `user_role_assignments` → `role_permissions`. Admin quản lý vai trò tại module `rbac`.
- **Refresh token rotation**: mỗi lần refresh, token cũ bị thu hồi; dùng lại token đã rotate sẽ bị từ chối.
- **Mật khẩu**: hash bằng `bcryptjs`.
- **Thiết bị QR**: đăng nhập qua `/device-auth/login`, nhận token thiết bị riêng (`JWT_DEVICE_ACCESS_SECRET`) chỉ dùng cho `/check-in`.

## 7. Firebase Phone Authentication cho Patient

1. Trong Firebase Console, bật provider **Authentication → Sign-in method → Phone** và thêm domain frontend vào **Authorized domains**.
2. Điền cấu hình Web App `NEXT_PUBLIC_FIREBASE_*` ở frontend. Đây là cấu hình public dành cho trình duyệt, không phải service-account secret.
3. Backend luôn cần `FIREBASE_PROJECT_ID`, sau đó dùng một trong hai cách cấp quyền:
   - đặt `GOOGLE_APPLICATION_CREDENTIALS` trỏ tới service-account JSON ở môi trường chạy; hoặc
   - điền thêm `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`.
4. Không commit service-account JSON hoặc private key thật vào repository.

Trình duyệt dùng Firebase SDK và invisible reCAPTCHA để gửi SMS. Sau khi bệnh nhân nhập đúng OTP, frontend lấy Firebase ID token rồi gửi qua BFF tới `POST /patient-auth/firebase/session`. Backend xác minh chữ ký, thời hạn token, `sign_in_provider=phone` và lấy `phone_number` trực tiếp từ token; số điện thoại trong request của trình duyệt không được tin cậy.

Nếu số điện thoại đã tồn tại, backend phát session Patient. Nếu chưa tồn tại, backend chỉ phát registration ticket ngắn hạn; bệnh nhân hoàn tất hồ sơ rồi mới được tạo tài khoản và session. Các endpoint OTP tự quản lý cũ vẫn được giữ tạm thời để tương thích, nhưng giao diện Patient không gọi chúng.

### Cơ chế Auth Patient
- **Token hoàn toàn tách biệt Staff**: strategy Passport riêng tên `'patient-jwt'`, secret riêng (`JWT_PATIENT_ACCESS_SECRET`/`JWT_PATIENT_REFRESH_SECRET`) — token Staff không dùng được cho route Patient và ngược lại, kể cả khi cả hai đều là JWT hợp lệ.
- **Không phải global guard**: `PatientJwtAuthGuard` chỉ gắn thủ công ở route cần (`/patients/me`, `/patient-auth/logout`) vì phần lớn route trong app là dành cho Staff. Toàn bộ `PatientAuthController`/`PatientsController` đều có `@Public()` ở mức class để guard riêng của Patient xử lý.
- **Xác minh số điện thoại**: Firebase gửi SMS và xác minh OTP; backend chỉ nhận Firebase ID token, kiểm tra token đã bị thu hồi và chỉ chấp nhận provider `phone` có claim `phone_number` hợp lệ.
- **Chống lạm dụng**: Firebase reCAPTCHA bảo vệ bước gửi SMS; endpoint đổi Firebase token thành session còn được rate-limit theo IP và số điện thoại.
- **Đăng ký an toàn**: registration ticket được ký bằng secret dẫn xuất riêng và không dùng được như Patient access token.

## Xem dữ liệu bằng Prisma Studio

```powershell
npm run prisma:studio
```

## Admin Patient Flow Simulator

Simulator mặc định bị tắt (`SIMULATION_ENABLED=false`). Kiến trúc hiện tại
dùng cùng Visit/Check-in/Doctor services và các bản ghi physical Room; vì vậy
chỉ đặt `SIMULATION_ENABLED=true` cho một deployment và database dành riêng
cho simulation, tuyệt đối không bật trên database nhận traffic thật. Database
room lease ngăn hai SimulationRun cùng chiếm một phòng, nhưng không thay thế
ranh giới database này.

AI Routing Lab (trong `simulation/ai-routing-lab`) cần Python runtime trong `research_rl/` và checkpoint mô hình đã huấn luyện tại `research_rl/artifacts/`. Checkpoint và báo cáo nghiên cứu không thuộc bản phân phối: API lịch sử nghiên cứu trả trạng thái `NOT_INCLUDED` (không có dữ liệu), `LOAD_FAILED` (có nhưng đọc lỗi) hoặc `AVAILABLE`, và giao diện hiển thị thông báo tương ứng thay vì danh sách rỗng.

## Testing và safety gate

Unit/characterization test không cần database; DB smoke/reconciliation chạy riêng trên MySQL:

```powershell
npm test              # chạy 1 lần
npm run test:ci       # deterministic, run-in-band cho CI
npm run test:watch    # chạy lại tự động khi sửa file
npm run test:cov      # kèm coverage report
npm run typecheck
npm run lint
```

### System flow test trên API đang chạy

Sau khi đã chạy seed và mở Backend ở port 3000:

```powershell
npm run prisma:seed
npm run start:dev
# mở terminal khác
npm run test:system
```

Luồng này tự động kiểm tra: Admin đăng nhập và tạo workflow DAG, từ chối cycle,
Patient tạo Visit, Routing chọn phòng, thiết bị QR check-in, Doctor xác nhận phòng,
xem hàng đợi, bắt đầu/hoàn tất từng bước, mở khóa bước kế tiếp, hoàn tất Visit và
ma trận phân quyền Admin/Doctor/Patient/Device. Workflow, Patient, Visit và refresh
token tạm được dọn trong `finally`, kể cả khi test thất bại giữa chừng.

`npm run test:system` cần `SYSTEM_TEST_ADMIN_PASSWORD`, `SYSTEM_TEST_DOCTOR_PASSWORD`
và `SYSTEM_TEST_SCANNER_SECRET` khớp với giá trị đã dùng khi seed (tuỳ chọn:
`SYSTEM_TEST_API_URL`, `SYSTEM_TEST_ADMIN_EMAIL`). `test:system:isolated` tự sinh
credential ngẫu nhiên cho mỗi lần chạy. Test này dùng
Patient JWT ngắn hạn ký bằng secret local để tập trung vào luồng khám; việc gửi SMS
và xác minh Firebase Phone Authentication cần kiểm tra riêng bằng Firebase test phone
number hoặc Emulator.

Chạy tự động trên MySQL dùng một lần (database tạm, migration, seed, backend, system test, dọn dẹp):

```powershell
npm run test:system:isolated
```

### Contract và research data

```powershell
npm run contract:check   # sinh lại OpenAPI contract Staff và so sánh với bản đã commit
npm run test:research    # kiểm thử với dữ liệu nghiên cứu AI Routing Lab (chỉ có trong môi trường nghiên cứu)
```

`test:research` cần thư mục `docs/` và `research_rl/artifacts/`; hai thư mục này không thuộc bản phân phối, nên lệnh sẽ báo lỗi rõ ràng (không bỏ qua) nếu thiếu dữ liệu. `npm test`/`test:ci` không phụ thuộc dữ liệu nghiên cứu.

## Database safety

```powershell
npm run db:inventory       # metadata + count, không đọc row data
npm run db:reconcile       # 20 invariant checks
npm run db:drift:check     # live schema vs Prisma, read-only
npm run db:baseline:draft  # sinh draft SQL; không apply/resolve migration
npm run db:backup          # backup + SHA-256 + count manifest
```

Không replay hai migration lịch sử lên database legacy/production có sẵn. Xem `prisma/baseline/README.md`.

## Docker

```powershell
# Tạo Backend/.env như mục 2, đặt thêm MYSQL_ROOT_PASSWORD, MYSQL_PASSWORD và DATABASE_URL_DOCKER

docker compose up -d mysql
docker compose --profile operations run --rm migrate
docker compose up -d app
```

Migration là job riêng có approval; API **không** tự chạy migration lúc startup. Server chạy tại `http://localhost:3000`; Swagger chỉ có khi `SWAGGER_ENABLED=true`.

**Chỉ cần MySQL, chạy code trên máy host (dev có hot-reload)?**
```powershell
docker compose up -d mysql
npm run start:dev
```

Xem `Dockerfile` và service `migrate` trong `docker-compose.yml` để biết ranh giới deploy.

## Design pattern áp dụng
- **Repository Pattern** — mọi câu gọi Prisma nằm trong `*.repository.ts`. Service không import `PrismaService.<model>` trực tiếp.
- **Mapper Pattern** — `UsersMapper`/`PatientsMapper` loại bỏ field nhạy cảm (`passwordHash`) trước khi trả ra ngoài, dù entity Prisma có field này.
- **Unit of Work** (`prisma.service.ts` → `transaction()`) — `POST /users/doctors` tạo `User`+`UserProfile`; hoàn tất đăng ký Patient tạo hồ sơ + session; `VisitsService.create()` copy Flow→VisitStep; `DoctorService.completeExam()` — đều trong cùng 1 transaction.
- **Guard-based RBAC** — `JwtAuthGuard`+`RolesGuard` (Staff) đăng ký global qua `APP_GUARD`, secure-by-default. `PatientJwtAuthGuard`/`DeviceJwtAuthGuard` KHÔNG global, gắn thủ công theo route — 3 hệ thống JWT hoàn toàn tách biệt, không dùng lẫn được.
- **Firebase Phone Authentication** — Firebase Web SDK gửi/xác minh OTP; Firebase Admin SDK xác minh ID token trước khi backend phát session nội bộ.
- **Event-driven** (`@nestjs/event-emitter`) — `VisitsService`/`RoutingEngineService`/`CheckInService`/`DoctorService`/`AdminQueueService` không import lẫn nhau, chỉ emit event (`visit-step.ready`, `visit.updated`, `room-queue.updated`) — `RoutingEngineService` và `RealtimeGateway` lắng nghe, tránh circular dependency.
- **Optimistic Locking** — `RoomRuntime.version`, dùng khi Doctor "start exam" (chống 2 request cùng claim 1 phòng).
- **Fractional Ordering** — `RoomQueueEntry.position` kiểu `Float`, Admin chèn giữa hàng đợi bằng trung điểm 2 vị trí lân cận, không cần re-index toàn bộ.

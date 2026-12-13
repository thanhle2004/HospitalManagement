# Hospital Patient Flow Routing

Hệ thống web điều phối luồng bệnh nhân trong bệnh viện: bệnh nhân đăng ký dịch vụ khám, hệ thống tự động chọn phòng phù hợp cho từng bước khám, bệnh nhân check-in bằng mã QR và bác sĩ xử lý hàng đợi theo thời gian thực.

## Tính năng

- **Quy trình khám dạng DAG** — Admin định nghĩa dịch vụ/quy trình gồm nhiều bước và phụ thuộc giữa các bước; hệ thống kiểm tra không có chu trình.
- **Routing Engine** — khi một bước khám sẵn sàng, chọn phòng theo chiến lược cấu hình được (mặc định: thời gian chờ ước tính nhỏ nhất). Chỉ chọn phòng đang hoạt động, có bác sĩ đã xác nhận phòng trực và có thiết bị quét đang hoạt động.
- **Check-in bằng QR** — bệnh nhân xuất trình mã QR, thiết bị quét tại phòng xác nhận và đưa bệnh nhân vào hàng đợi trong một transaction.
- **Workspace bác sĩ** — xác nhận phòng trực, xem hàng đợi, bắt đầu/hoàn tất khám; hoàn tất một bước mở khóa các bước kế tiếp.
- **Cổng bệnh nhân (PWA)** — đăng nhập bằng số điện thoại (Firebase Phone Authentication), chọn dịch vụ, theo dõi lượt khám.
- **Quản trị** — Doctor, vai trò và permission (RBAC), phòng, loại phòng, thiết bị, phân công trực, hàng đợi toàn viện, audit log.
- **Realtime** — cập nhật hàng đợi và trạng thái lượt khám qua WebSocket.
- **Admin Patient Flow Simulator và AI Routing Lab** (tuỳ chọn, tắt mặc định) — mô phỏng luồng bệnh nhân để so sánh các chiến lược routing.

## Kiến trúc

```
Trình duyệt (Admin / Doctor / Patient PWA / Scanner PWA)
        │  cookie httpOnly (Staff, Patient) · token thiết bị (Scanner)
        ▼
Frontend Next.js — Route Handler BFF (/api/session, /api/backend, /api/patient, /api/scanner)
        │  HTTP + JWT
        ▼
Backend NestJS — JwtAuthGuard → RolesGuard → PermissionsGuard
        │  Prisma (transaction, optimistic locking)
        ▼
MySQL 8
```

- Ba loại JWT tách biệt: Staff, Patient, thiết bị quét — token loại này không dùng được cho route của loại khác.
- Các service giao tiếp qua event (`@nestjs/event-emitter`) để tránh phụ thuộc vòng; `RealtimeGateway` đẩy cập nhật tới client.

## Công nghệ

| Thành phần | Công nghệ |
|---|---|
| Backend | NestJS 10, Prisma 5, MySQL 8, Zod (`nestjs-zod`), Passport JWT, Socket.IO, Firebase Admin SDK |
| Frontend | Next.js 16 (App Router), React 19, TanStack Query, Zustand, React Hook Form, Tailwind CSS v4, Firebase Web SDK |
| Kiểm thử | Jest, Playwright, `node --test` |
| Hạ tầng | Docker / Docker Compose, GitHub Actions |

## Cấu trúc repository

```
Backend/      # API NestJS, Prisma schema + migrations, seed, scripts kiểm thử/vận hành
Frontend/     # ứng dụng Next.js (Staff, Patient PWA, Scanner PWA, BFF)
contracts/    # OpenAPI contract của các API Staff quan trọng (dùng cho kiểm tra contract)
research_rl/  # runtime Python tối thiểu cho AI Routing Lab (không gồm dữ liệu/checkpoint)
```

## Yêu cầu

- Node.js **22** trở lên, npm
- MySQL 8
- Dự án Firebase có bật Phone Authentication (cho đăng nhập Bệnh nhân)
- Tuỳ chọn: Docker; Python 3 (chỉ khi dùng AI Routing Lab)

## Cấu hình môi trường

Repository không chứa file môi trường. Tạo:

- `Backend/.env` — danh sách biến và giá trị mặc định: [Backend/README.md](Backend/README.md#2-cấu-hình-database--jwt)
- `Frontend/.env.local` — xem [Frontend/README.md](Frontend/README.md#cài-đặt)

Không commit file môi trường, khoá JWT, service-account Firebase hay credential thật.

## Cài đặt

```powershell
cd Backend;  npm install
cd ../Frontend;  npm install
```

## Thiết lập database

```powershell
cd Backend
npm run prisma:generate
npm run prisma:migrate:deploy
npm run prisma:seed        # chỉ trên database phát triển/demo
```

Seed tạo tài khoản Admin đầu tiên và dữ liệu demo (phòng, bác sĩ, thiết bị, dịch vụ). Seed không có credential mặc định: đặt `SEED_ADMIN_PASSWORD`, `SEED_DOCTOR_PASSWORD`, `SEED_SCANNER_SECRET` (giá trị ngẫu nhiên, ≥ 12 ký tự) trong `Backend/.env` trước khi chạy.

## Chạy ứng dụng

```powershell
cd Backend;  npm run start:dev     # http://localhost:3000 (Swagger: /docs)
cd Frontend; npm run dev           # http://localhost:3001
```

## Kiểm thử

```powershell
# Backend
npm run typecheck; npm run lint; npm run test:ci
npm run test:system:isolated      # luồng end-to-end trên MySQL tạm thời
npm run contract:check

# Frontend
npm run typecheck; npm run lint; npm run test:unit; npm run test:pwa; npm run test:e2e
```

Chi tiết từng lệnh: [Backend/README.md](Backend/README.md#testing-và-safety-gate), [Frontend/README.md](Frontend/README.md#kiểm-thử).

## Bảo mật

- Token Staff/Patient chỉ nằm trong cookie httpOnly do BFF quản lý; request thay đổi dữ liệu qua BFF phải có `Origin` hợp lệ.
- Mọi route Backend mặc định yêu cầu xác thực; phân quyền theo vai trò và permission (RBAC).
- Refresh token được rotate; mật khẩu hash bằng bcrypt; rate limit cho đăng nhập.
- Số điện thoại bệnh nhân lấy từ Firebase ID token đã xác minh, không tin dữ liệu từ trình duyệt.
- Swagger tắt mặc định khi `NODE_ENV=production`.
- Simulator chỉ bật (`SIMULATION_ENABLED=true`) trên database dành riêng cho mô phỏng.

## Triển khai

- `Backend/Dockerfile` và `Backend/docker-compose.yml` (service `mysql`, `app`, job `migrate` riêng). API không tự chạy migration khi khởi động.
- Frontend build bằng `npm run build` và chạy `npm start`, đặt sau reverse proxy HTTPS; đặt `BACKEND_INTERNAL_URL` và `BFF_PUBLIC_ORIGINS` (origin công khai chính xác, ví dụ `https://app.example.com`).
- CI (GitHub Actions) chạy validate Prisma, typecheck, lint, contract check, unit test, build, migration + drift check, system test và health smoke trên MySQL tạm.

## AI Routing Lab và dữ liệu nghiên cứu

Checkpoint mô hình, kết quả thực nghiệm và báo cáo nghiên cứu **không** thuộc repository này. Khi thiếu, AI Routing Lab hiển thị trạng thái "không có trong bản phân phối" thay vì lỗi; các tính năng còn lại của hệ thống không phụ thuộc vào dữ liệu này.

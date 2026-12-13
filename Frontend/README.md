# HospitalManagement — Frontend

Next.js 16 (App Router) — giao diện web cho hệ thống điều phối luồng bệnh nhân: khu vực Admin, workspace Bác sĩ, cổng Bệnh nhân (PWA) và trạm quét QR (PWA).

## Stack

- **Next.js 16** (App Router) + **React 19**
- **TanStack Query** — server state (gọi API, cache, refetch)
- **Zustand** — client state nhỏ (thông tin người dùng của phiên; không chứa token)
- **React Hook Form + Zod** — validate form
- **Tailwind CSS v4** — styling, UI primitive tự viết trong `components/ui`
- **socket.io-client** — cập nhật realtime (hàng đợi, Visit, mô phỏng)
- **Firebase Web SDK** — đăng nhập Bệnh nhân bằng số điện thoại
- **@zxing/browser** — đọc mã QR bằng camera ở trạm quét

## Chức năng chính

| Khu vực | Đường dẫn | Nội dung |
|---|---|---|
| Đăng nhập Staff | `/login` | Admin/Doctor đăng nhập; chuyển tới workspace theo vai trò |
| Admin | `/admin/...` | Dashboard, Doctor, vai trò (RBAC), Patient, PatientType, RoomType, Room, thiết bị, phân công trực, dịch vụ/quy trình khám, hàng đợi toàn viện, activity log, Simulator, AI Routing Lab |
| Bác sĩ | `/doctor` | Xác nhận phòng trực, xem hàng đợi phòng, bắt đầu/hoàn tất khám |
| Bệnh nhân (PWA) | `/patient/...` | Đăng nhập bằng số điện thoại, chọn dịch vụ, theo dõi lượt khám, hiển thị mã QR check-in |
| Trạm quét QR (PWA) | `/scanner` | Thiết bị đăng nhập, quét QR của bệnh nhân để check-in vào phòng |

## Kiến trúc xác thực (BFF)

Trình duyệt không giữ token Staff/Patient. Các Route Handler của Next.js đóng vai trò BFF:

- `/api/session` — đăng nhập/đăng xuất/làm mới phiên Staff; token lưu trong cookie **httpOnly** (`sameSite=lax`, `secure` khi production).
- `/api/backend/[...path]` — proxy request Staff tới Backend, gắn access token từ cookie và tự refresh khi hết hạn.
- `/api/patient/session`, `/api/patient/backend/[...path]` — tương tự cho phiên Bệnh nhân, cookie riêng.
- `/api/scanner/[action]` — chỉ chuyển tiếp `login`, `me`, `check-in` của thiết bị quét; token thiết bị giữ trong bộ nhớ trang scanner và gửi qua header `Authorization`.

Request thay đổi dữ liệu (POST/PUT/PATCH/DELETE) qua BFF phải có header `Origin` hợp lệ. `src/proxy.ts` chuyển hướng về trang đăng nhập khi không có cookie phiên cho `/admin`, `/doctor`, `/patient`; quyền thực tế luôn do Backend kiểm tra ở từng request.

## Cấu trúc

```
src/
  app/
    (staff)/          # /login, /admin/..., /doctor, /workspace-unavailable
    patient/          # cổng Bệnh nhân (PWA) + manifest
    scanner/          # trạm quét QR (PWA) + manifest
    api/              # Route Handler BFF (session, backend proxy, patient, scanner)
  features/           # logic theo domain: api.ts + hooks.ts + types.ts (không chứa page)
  components/
    ui/               # primitive: Button, Input, Card, Dialog...
    layout/           # StaffShell, DoctorShell, AuthGuard, Toaster
  lib/
    api-client.ts     # fetch wrapper qua BFF, hiểu response envelope của Backend
    server/           # helper phía server cho cookie phiên và proxy
  generated/          # contract TypeScript sinh từ OpenAPI Staff của Backend
  proxy.ts            # chặn route cần phiên đăng nhập
public/               # icon, service worker cho Patient/Scanner PWA
tests/                # unit test (node --test)
e2e/, e2e-pwa/, e2e-phase2/   # Playwright
```

Component trong `app/` không gọi API trực tiếp — luôn qua hook trong `features/*/hooks.ts`.

## Cài đặt

```powershell
npm install
```

Tạo `Frontend/.env.local` (đã được `.gitignore` loại trừ — **không commit**):

| Biến | Mục đích | Mặc định |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | URL công khai của Backend API | `http://localhost:3000` |
| `BACKEND_INTERNAL_URL` | URL Backend mà server Next.js (BFF) gọi tới; dùng khi khác URL công khai | giá trị `NEXT_PUBLIC_API_URL` |
| `NEXT_PUBLIC_WS_URL` | URL Socket.IO realtime | — |
| `BFF_PUBLIC_ORIGINS` | Danh sách origin công khai (phân tách bằng dấu phẩy) được chấp nhận cho request thay đổi dữ liệu qua BFF. **Bắt buộc khi triển khai** dưới domain/reverse proxy: server Next.js production chỉ tự nhận `http://localhost:<port>` là same-origin, nên thiếu biến này thì mọi đăng nhập/thao tác từ domain công khai bị từ chối (403). Mỗi mục phải khớp chính xác origin (ví dụ `https://app.example.com`, không có `/` cuối, không hỗ trợ wildcard) | chỉ chấp nhận same-origin |
| `STAFF_ACCESS_COOKIE_MAX_AGE_SECONDS`, `STAFF_REFRESH_COOKIE_MAX_AGE_SECONDS` | Thời hạn cookie phiên Staff | `900`, `604800` |
| `PATIENT_ACCESS_COOKIE_MAX_AGE_SECONDS`, `PATIENT_REFRESH_COOKIE_MAX_AGE_SECONDS` | Thời hạn cookie phiên Patient | `900`, `604800` |
| `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID`, `NEXT_PUBLIC_FIREBASE_APP_ID`, `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Cấu hình Firebase Web SDK cho đăng nhập Patient (lấy từ Firebase Console; là cấu hình public, không phải secret) | — |
| `NEXT_PUBLIC_FIREBASE_AUTH_TESTING` | `true` chỉ khi dùng số điện thoại thử nghiệm của Firebase ở môi trường dev | `false` |

## Chạy dev

```powershell
npm run dev
```

Chạy ở **port 3001** (Backend dùng port 3000). Mở `http://localhost:3001/login` cho Staff, `http://localhost:3001/patient` cho Bệnh nhân, `http://localhost:3001/scanner` cho trạm quét.

Tài khoản Staff và thiết bị demo được tạo bởi `npm run prisma:seed` ở Backend (xem `Backend/README.md`, mục 4).

## Kiểm thử

```powershell
npm run lint
npm run typecheck
npm run test:unit          # unit test
npm run test:pwa           # kiểm tra service worker của Patient PWA
npm run test:e2e           # Playwright (cần trình duyệt: npx playwright install chromium)
npm run test:pwa:browser   # Playwright cho Patient PWA
```

## Build production

```powershell
npm run build
npm start
```

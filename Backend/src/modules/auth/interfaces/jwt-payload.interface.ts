import { UserRole } from '@prisma/client';

export interface JwtPayload {
  exp?: number;
  /** user id (uuid) */
  sub: string;
  role: UserRole;
  /** Optional để access token đã cấp trước migration (mặc định version 0) vẫn dùng được. */
  tokenVersion?: number;
  /** ID refresh-token row đại diện phiên; token legacy có thể chưa có. */
  sid?: string;
  /** Chỉ còn để đọc token legacy; token mới không nhúng email/PII. */
  email?: string;
}

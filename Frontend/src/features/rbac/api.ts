import { apiFetch } from "@/lib/api-client";
import type { CreateRolePayload, CreateStaffPayload, Paginated, Permission, Role, StaffRoleSummary } from "./types";

async function listAll<T>(path: string) {
  const load = (page: number) => apiFetch<Paginated<T>>(`${path}?page=${page}&limit=100`);
  const first = await load(1);
  const items = [...first.items];
  for (let page = 2; page <= Math.ceil(first.total / first.limit); page++) {
    items.push(...(await load(page)).items);
  }
  return { ...first, items, limit: items.length };
}

export const rbacApi = {
  listRoles: () => listAll<Role>("/api/v1/roles"),
  listPermissions: () => apiFetch<Paginated<Permission>>("/api/v1/permissions?page=1&limit=100"),
  listStaff: () => listAll<StaffRoleSummary>("/api/v1/staff"),
  createRole: (payload: CreateRolePayload) =>
    apiFetch<Role>("/api/v1/roles", { method: "POST", body: JSON.stringify(payload) }),
  assignRole: (userId: string, roleCode: string, reason: string) =>
    apiFetch<void>(`/api/v1/staff/${userId}/roles`, { method: "POST", body: JSON.stringify({ roleCode, reason }) }),
  revokeRole: (userId: string, roleCode: string, reason: string) =>
    apiFetch<void>(`/api/v1/staff/${userId}/roles/${encodeURIComponent(roleCode)}`, { method: "DELETE", body: JSON.stringify({ reason }) }),
  createStaff: (payload: CreateStaffPayload) =>
    apiFetch("/api/v1/staff", { method: "POST", body: JSON.stringify(payload) }),
  updateStaffStatus: (userId: string, status: "ACTIVE" | "INACTIVE" | "LOCKED", reason: string) =>
    apiFetch(`/api/v1/staff/${userId}/status`, { method: "PATCH", body: JSON.stringify({ status, reason }) }),
};

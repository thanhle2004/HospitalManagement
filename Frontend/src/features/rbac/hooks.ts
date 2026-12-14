"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { presentError } from "@/i18n/errors";
import { currentMessages } from "@/i18n/provider";
import { toast } from "@/lib/toast-store";
import { rbacApi } from "./api";
import type { CreateRolePayload, CreateStaffPayload } from "./types";

export function useRoles() {
  return useQuery({ queryKey: ["rbac", "roles"], queryFn: rbacApi.listRoles });
}

export function usePermissions() {
  return useQuery({ queryKey: ["rbac", "permissions"], queryFn: rbacApi.listPermissions });
}

export function useStaffRoles() {
  return useQuery({ queryKey: ["rbac", "staff"], queryFn: rbacApi.listStaff });
}

export function useCreateRole() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateRolePayload) => rbacApi.createRole(payload),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ["rbac", "roles"] });
      toast.success(currentMessages().toasts.roleCreated);
    },
    onError: (error) => toast.error(presentError(error, currentMessages().toasts.roleCreateFailed)),
  });
}

export function useAssignRole() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, roleCode, reason }: { userId: string; roleCode: string; reason: string }) => rbacApi.assignRole(userId, roleCode, reason),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ["rbac"] });
      toast.success(currentMessages().toasts.roleAssigned);
    },
    onError: (error) => toast.error(presentError(error, currentMessages().toasts.roleAssignFailed)),
  });
}

export function useRevokeRole() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, roleCode, reason }: { userId: string; roleCode: string; reason: string }) => rbacApi.revokeRole(userId, roleCode, reason),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ["rbac"] });
      toast.success(currentMessages().toasts.roleRevoked);
    },
    onError: (error) => toast.error(presentError(error, currentMessages().toasts.roleRevokeFailed)),
  });
}

export function useCreateStaff() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateStaffPayload) => rbacApi.createStaff(payload),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ["rbac", "staff"] });
      toast.success(currentMessages().toasts.staffCreated);
    },
    onError: (error) => toast.error(presentError(error, currentMessages().toasts.accountCreateFailed)),
  });
}

export function useUpdateStaffStatus() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, status, reason }: { userId: string; status: "ACTIVE" | "INACTIVE" | "LOCKED"; reason: string }) => rbacApi.updateStaffStatus(userId, status, reason),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ["rbac", "staff"] });
      toast.success(currentMessages().toasts.accountStatusUpdated);
    },
    onError: (error) => toast.error(presentError(error, currentMessages().toasts.accountStatusFailed)),
  });
}

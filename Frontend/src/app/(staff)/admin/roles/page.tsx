"use client";
import { normalizeSearch, useTableFilter } from "@/components/ui/use-table-filter";

import { FormEvent, useState } from "react";
import { Lock, Plus, RefreshCw, ShieldPlus, Unlock, UserCog, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAssignRole, useCreateRole, useCreateStaff, usePermissions, useRevokeRole, useRoles, useStaffRoles, useUpdateStaffStatus } from "@/features/rbac/hooks";
import type { StaffRoleCode, StaffRoleSummary } from "@/features/rbac/types";
import { useT } from "@/i18n/provider";

const STAFF_ROLES: StaffRoleCode[] = ["ADMIN", "DOCTOR", "NURSE", "RECEPTIONIST", "LAB_TECHNICIAN", "PHARMACIST", "CASHIER"];

export default function RolesPage() {
  const roles = useRoles();
  const all = useT();
  const t = all.roles;
  const permissions = usePermissions();
  const createRole = useCreateRole();
  const staff = useStaffRoles();
  const roleTable = useTableFilter(roles.data?.items,
    (role) => [role.code, role.name, ...role.permissions].join(" "),
    (role) => role.name, t.searchRoles, t.sortRoles);
  const staffTable = useTableFilter(staff.data?.items,
    (member) => [member.fullName, member.email, ...member.roles].join(" "),
    (member) => member.fullName || member.email, t.searchStaff, t.sortStaff);
  const assignRole = useAssignRole();
  const revokeRole = useRevokeRole();
  const createStaff = useCreateStaff();
  const updateStaffStatus = useUpdateStaffStatus();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [order, setOrder] = useState("asc");
  const query = normalizeSearch(search.trim());
  const visiblePermissions = (permissions.data?.items ?? [])
    .filter(({ code, name }) => normalizeSearch(`${code} ${name}`).includes(query))
    .sort((a, b) => a.code.localeCompare(b.code) * (order === "asc" ? 1 : -1));
  const [staffTarget, setStaffTarget] = useState<StaffRoleSummary | null>(null);
  const [roleCode, setRoleCode] = useState("");
  const [reason, setReason] = useState("");
  const [staffFormOpen, setStaffFormOpen] = useState(false);
  const [staffEmail, setStaffEmail] = useState("");
  const [staffPassword, setStaffPassword] = useState("");
  const [staffName, setStaffName] = useState("");
  const [staffPhone, setStaffPhone] = useState("");
  const [staffRole, setStaffRole] = useState<StaffRoleCode>("DOCTOR");
  const [staffReason, setStaffReason] = useState("");
  const [statusTarget, setStatusTarget] = useState<StaffRoleSummary | null>(null);
  const [statusReason, setStatusReason] = useState("");
  const selectedStaff = staff.data?.items.find((member) => member.id === staffTarget?.id) ?? staffTarget;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    createRole.mutate(
      { code, name, description: description || undefined, permissionCodes: selected },
      { onSuccess: () => { setOpen(false); setCode(""); setName(""); setDescription(""); setSelected([]); } },
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">{t.title}</h1>
          <p className="text-sm text-slate-500">{t.subtitle}</p>
        </div>
        <Button onClick={() => { setSearch(""); setOrder("asc"); setOpen(true); }}><ShieldPlus className="h-4 w-4" />{t.createRole}</Button>
      </div>

      {roles.isError ? (
        <Card className="p-8 text-center">
          <p className="mb-4 text-sm text-red-600">{t.rolesLoadFailed}</p>
          <Button variant="outline" onClick={() => roles.refetch()}><RefreshCw className="h-4 w-4" />{all.common.retry}</Button>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          {roleTable.controls}
          <Table key={roleTable.key} containerClassName="max-h-[clamp(14rem,42dvh,26rem)] overflow-y-auto rounded-none border-0 border-t">
            <TableHeader><TableRow><TableHead>{t.code}</TableHead><TableHead>{t.name}</TableHead><TableHead>{t.permissions}</TableHead><TableHead>{t.staffCount}</TableHead></TableRow></TableHeader>
            <TableBody>
              {roles.isLoading && <TableRow><TableCell colSpan={4} className="py-8 text-center text-slate-500">{all.common.loading}</TableCell></TableRow>}
              {roles.data?.items.length === 0 && <TableRow><TableCell colSpan={4} className="py-8 text-center text-slate-500">{t.noRoles}</TableCell></TableRow>}
              {!!roles.data?.items.length && !roleTable.rows.length && <TableRow><TableCell colSpan={4} className="py-8 text-center text-slate-500">{t.noResults}</TableCell></TableRow>}
              {roleTable.rows.map((role) => (
                <TableRow key={role.id}>
                  <TableCell><Badge variant={role.isSystem ? "info" : "default"}>{role.code}</Badge></TableCell>
                  <TableCell><div className="font-medium text-slate-900">{role.name}</div><div className="text-xs text-slate-500">{role.description ?? "—"}</div></TableCell>
                  <TableCell><div className="flex flex-wrap gap-1">{role.permissions.length ? role.permissions.map((permission) => <Badge key={permission}>{permission}</Badge>) : <span className="text-slate-400">{t.noPermissions}</span>}</div></TableCell>
                  <TableCell>{role.assignedUserCount}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      <div>
        <div className="flex items-center justify-between gap-4"><div><h2 className="text-lg font-semibold text-slate-900">{t.staffTitle}</h2><p className="text-sm text-slate-500">{t.staffHint}</p></div><Button variant="outline" onClick={() => setStaffFormOpen(true)}><Plus className="h-4 w-4" />{t.createStaff}</Button></div>
      </div>
      {staff.isError ? (
        <Card className="p-8 text-center"><p className="mb-4 text-sm text-red-600">{t.staffLoadFailed}</p><Button variant="outline" onClick={() => staff.refetch()}><RefreshCw className="h-4 w-4" />{all.common.retry}</Button></Card>
      ) : (
        <Card className="overflow-hidden">
          {staffTable.controls}
          <Table key={staffTable.key} containerClassName="max-h-[clamp(14rem,42dvh,26rem)] overflow-y-auto rounded-none border-0 border-t">
            <TableHeader><TableRow><TableHead>{t.member}</TableHead><TableHead>{t.status}</TableHead><TableHead>{t.rolesColumn}</TableHead><TableHead className="text-right">{all.common.actions}</TableHead></TableRow></TableHeader>
            <TableBody>
              {staff.isLoading && <TableRow><TableCell colSpan={4} className="py-8 text-center text-slate-500">{all.common.loading}</TableCell></TableRow>}
              {staff.data?.items.length === 0 && <TableRow><TableCell colSpan={4} className="py-8 text-center text-slate-500">{t.noStaff}</TableCell></TableRow>}
              {!!staff.data?.items.length && !staffTable.rows.length && <TableRow><TableCell colSpan={4} className="py-8 text-center text-slate-500">{t.noResults}</TableCell></TableRow>}
              {staffTable.rows.map((member) => (
                <TableRow key={member.id}>
                  <TableCell><div className="font-medium text-slate-900">{member.fullName ?? t.noProfile}</div><div className="text-xs text-slate-500">{member.email}</div></TableCell>
                  <TableCell><Badge variant={member.status === "ACTIVE" ? "success" : member.status === "LOCKED" ? "destructive" : "default"}>{t.statusLabels[member.status] ?? member.status}</Badge></TableCell>
                  <TableCell><div className="flex flex-wrap gap-1">{member.roles.map((assignedRole) => <Badge key={assignedRole}>{assignedRole}</Badge>)}</div></TableCell>
                  <TableCell className="text-right"><div className="flex justify-end gap-1"><Button variant="ghost" size="sm" onClick={() => { setStaffTarget(member); setRoleCode(""); setReason(""); }}><UserCog className="h-4 w-4" />{t.assignRoles}</Button><Button variant="ghost" size="sm" title={member.status === "ACTIVE" ? t.lockAccount : t.unlockAccount} aria-label={member.status === "ACTIVE" ? t.lockAccount : t.unlockAccount} onClick={() => { setStatusTarget(member); setStatusReason(""); }}>{member.status === "ACTIVE" ? <Lock className="h-4 w-4 text-red-600" /> : <Unlock className="h-4 w-4 text-green-600" />}</Button></div></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title={t.createRole} description={t.roleDialog.description}
          className="max-w-lg">
          <form className="flex flex-col gap-4" onSubmit={submit}>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2"><Label htmlFor="role-code">{t.roleDialog.code}</Label><Input id="role-code" value={code} onChange={(event) => setCode(event.target.value.toUpperCase())} placeholder="NURSE" required minLength={2} /></div>
              <div className="space-y-2"><Label htmlFor="role-name">{t.roleDialog.name}</Label><Input id="role-name" value={name} onChange={(event) => setName(event.target.value)} required /></div>
            </div>
            <div className="space-y-2"><Label htmlFor="role-description">{t.roleDialog.description2}</Label><Input id="role-description" value={description} onChange={(event) => setDescription(event.target.value)} /></div>
            <fieldset className="min-w-0 space-y-2">
              <legend className="text-sm font-medium">{t.roleDialog.permissions} ({selected.length}/{permissions.data?.items.length ?? 0})</legend>
              <div className="flex gap-2">
                <Input type="search" className="min-w-0" aria-label={t.roleDialog.search}
                  placeholder={t.roleDialog.search} value={search} onChange={(event) => setSearch(event.target.value)}
                  onKeyDown={(event) => { if (event.key === "Enter") event.preventDefault(); }} />
                <select aria-label={t.roleDialog.sort} title={t.roleDialog.sort} value={order}
                  onChange={(event) => setOrder(event.target.value)}
                  className="rounded-md border border-slate-300 bg-white px-2 text-sm">
                  <option value="asc">A → Z</option>
                  <option value="desc">Z → A</option>
                </select>
              </div>
              {permissions.isLoading && <p className="text-sm text-slate-500">{t.roleDialog.loadingPermissions}</p>}
              {permissions.isError && <Button type="button" variant="outline" onClick={() => permissions.refetch()}>{t.roleDialog.reloadPermissions}</Button>}
              {permissions.data && (
                <div key={query + order} className="h-[clamp(9rem,calc(100dvh-29rem),20rem)] divide-y overflow-y-auto overscroll-contain rounded-md border border-slate-200">
                  {!visiblePermissions.length && <p className="p-4 text-center text-sm text-slate-500">{t.roleDialog.noMatches}</p>}
                  {visiblePermissions.map((permission) => (
                    <label key={permission.code} className="flex cursor-pointer items-start gap-2 px-3 py-2 text-sm [overflow-wrap:anywhere] hover:bg-slate-50 has-checked:bg-blue-50">
                      <input type="checkbox" className="mt-1" checked={selected.includes(permission.code)} onChange={(event) => setSelected((current) => event.target.checked ? [...current, permission.code] : current.filter((codeValue) => codeValue !== permission.code))} />
                      <span><span className="font-medium">{permission.code}</span><span className="block text-slate-500">{permission.name}</span></span>
                    </label>
                  ))}
                </div>
              )}
            </fieldset>
            <div className="flex flex-wrap justify-end gap-2"><Button type="button" variant="outline" onClick={() => setOpen(false)}>{all.common.cancel}</Button><Button type="submit" disabled={createRole.isPending || permissions.isError}>{createRole.isPending ? t.roleDialog.creating : t.createRole}</Button></div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!statusTarget} onOpenChange={(value) => !value && setStatusTarget(null)}>
        <DialogContent title={statusTarget?.status === "ACTIVE" ? t.statusDialog.lockTitle : t.statusDialog.unlockTitle} description={statusTarget ? t.statusDialog.description(statusTarget.fullName ?? statusTarget.email) : undefined}>
          <div className="space-y-4">
            <div className="space-y-2"><Label htmlFor="status-reason">{t.statusDialog.reason}</Label><Input id="status-reason" value={statusReason} onChange={(event) => setStatusReason(event.target.value)} minLength={3} required /></div>
            <div className="flex flex-wrap justify-end gap-2"><Button variant="outline" onClick={() => setStatusTarget(null)}>{all.common.cancel}</Button><Button variant={statusTarget?.status === "ACTIVE" ? "destructive" : "default"} disabled={!statusTarget || statusReason.trim().length < 3 || updateStaffStatus.isPending} onClick={() => statusTarget && updateStaffStatus.mutate({ userId: statusTarget.id, status: statusTarget.status === "ACTIVE" ? "LOCKED" : "ACTIVE", reason: statusReason }, { onSuccess: () => setStatusTarget(null) })}>{updateStaffStatus.isPending ? t.statusDialog.updating : all.common.confirm}</Button></div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={staffFormOpen} onOpenChange={setStaffFormOpen}>
        <DialogContent title={t.staffDialog.title} description={t.staffDialog.description}>
          <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); createStaff.mutate({ email: staffEmail, password: staffPassword, fullName: staffName, phone: staffPhone || undefined, role: staffRole, reason: staffReason }, { onSuccess: () => { setStaffFormOpen(false); setStaffEmail(""); setStaffPassword(""); setStaffName(""); setStaffPhone(""); setStaffReason(""); } }); }}>
            <div className="space-y-2"><Label htmlFor="staff-name">{t.staffDialog.fullName}</Label><Input id="staff-name" value={staffName} onChange={(event) => setStaffName(event.target.value)} required /></div>
            <div className="space-y-2"><Label htmlFor="staff-email">{t.staffDialog.email}</Label><Input id="staff-email" type="email" value={staffEmail} onChange={(event) => setStaffEmail(event.target.value)} required /></div>
            <div className="space-y-2"><Label htmlFor="staff-password">{t.staffDialog.tempPassword}</Label><Input id="staff-password" type="password" value={staffPassword} onChange={(event) => setStaffPassword(event.target.value)} minLength={8} required /></div>
            <div className="space-y-2"><Label htmlFor="staff-phone">{t.staffDialog.phone}</Label><Input id="staff-phone" value={staffPhone} onChange={(event) => setStaffPhone(event.target.value)} /></div>
            <div className="space-y-2"><Label htmlFor="staff-role">{t.staffDialog.initialRole}</Label><select id="staff-role" className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm" value={staffRole} onChange={(event) => setStaffRole(event.target.value as StaffRoleCode)}>{STAFF_ROLES.map((role) => <option key={role} value={role}>{t.roleLabels[role]}</option>)}</select></div>
            <div className="space-y-2"><Label htmlFor="staff-create-reason">{t.staffDialog.reason}</Label><Input id="staff-create-reason" value={staffReason} onChange={(event) => setStaffReason(event.target.value)} minLength={3} required /></div>
            <div className="flex flex-wrap justify-end gap-2"><Button type="button" variant="outline" onClick={() => setStaffFormOpen(false)}>{all.common.cancel}</Button><Button type="submit" disabled={createStaff.isPending}>{createStaff.isPending ? t.staffDialog.creating : t.staffDialog.create}</Button></div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!staffTarget} onOpenChange={(value) => !value && setStaffTarget(null)}>
        <DialogContent title={t.assignDialog.title} description={selectedStaff ? `${selectedStaff.fullName ?? selectedStaff.email} — ${selectedStaff.email}` : undefined}>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>{t.assignDialog.currentRoles}</Label>
              <div className="flex flex-wrap gap-2">
                {selectedStaff?.roles.map((assignedRole) => (
                  <Button key={assignedRole} type="button" variant="outline" size="sm" disabled={revokeRole.isPending || selectedStaff.roles.length <= 1 || reason.trim().length < 3} title={selectedStaff.roles.length <= 1 ? t.assignDialog.lastRole : t.assignDialog.revoke} onClick={() => revokeRole.mutate({ userId: selectedStaff.id, roleCode: assignedRole, reason })}>
                    {assignedRole}<X className="h-3 w-3 text-red-600" />
                  </Button>
                ))}
              </div>
            </div>
            <div className="space-y-2"><Label htmlFor="assignment-reason">{t.assignDialog.reason}</Label><Input id="assignment-reason" value={reason} onChange={(event) => setReason(event.target.value)} placeholder={t.assignDialog.reasonPlaceholder} minLength={3} /></div>
            <div className="space-y-2"><Label htmlFor="assignment-role">{t.assignDialog.roleToAssign}</Label>
              <select id="assignment-role" className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm" value={roleCode} onChange={(event) => setRoleCode(event.target.value)}>
                <option value="">{t.assignDialog.selectRole}</option>
                {roles.data?.items.filter((role) => !selectedStaff?.roles.includes(role.code)).map((role) => <option key={role.code} value={role.code}>{role.name} ({role.code})</option>)}
              </select>
            </div>
            <div className="flex flex-wrap justify-end gap-2"><Button variant="outline" onClick={() => setStaffTarget(null)}>{all.common.close}</Button><Button disabled={!selectedStaff || !roleCode || reason.trim().length < 3 || assignRole.isPending} onClick={() => selectedStaff && assignRole.mutate({ userId: selectedStaff.id, roleCode, reason }, { onSuccess: () => { setRoleCode(""); setReason(""); } })}>{assignRole.isPending ? t.assignDialog.assigning : t.assignDialog.assign}</Button></div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

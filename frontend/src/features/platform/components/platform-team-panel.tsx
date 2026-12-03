"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BadgeCheck, Ban, Eye, Pencil, Plus, ShieldCheck, Trash2, UserPlus, UserRound, UsersRound, X } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import Swal from "sweetalert2";
import { ApiError } from "@/lib/api/api-error";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField, NativeSelect, textareaClass } from "@/components/common/form-field";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { deactivatePlatformRole, createPlatformUser, deletePlatformUser, getPlatformTeamRole, listPlatformPermissions, listPlatformTeamRoles, listPlatformTeamUsers, savePlatformRole, sendPlatformUserVerification, setPlatformUserActive, updatePlatformUser, type PlatformPermission, type PlatformRole, type PlatformTeamUser } from "../api/platform-team.api";

const queryBase = ["platform", "team"] as const;
const CRUD_ACTIONS = new Set(["LIST", "VIEW", "CREATE", "EDIT", "UPDATE", "DELETE", "ARCHIVE", "RESTORE", "APPROVE", "VOID"]);
const MATRIX_COLUMNS = [
  { key: "LIST", label: "List", actions: ["LIST"] },
  { key: "VIEW", label: "View", actions: ["VIEW"] },
  { key: "CREATE", label: "Create", actions: ["CREATE"] },
  { key: "UPDATE", label: "Update", actions: ["EDIT", "UPDATE"] },
  { key: "DELETE", label: "Delete", actions: ["DELETE"] },
  { key: "MANAGE", label: "Manage", actions: ["ARCHIVE", "RESTORE", "APPROVE", "VOID"] },
  { key: "OTHER", label: "Other", actions: [] },
] as const;
const permissionBelongsToColumn = (action: string, column: typeof MATRIX_COLUMNS[number]) => {
  const columnActions: readonly string[] = column.actions;
  return column.key === "OTHER" ? !CRUD_ACTIONS.has(action) : columnActions.includes(action);
};
const dateLabel = (value: string | null) => value ? new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)) : "Never";
const errorLabel = (error: unknown) => error instanceof ApiError ? error.message : "Something went wrong. Please try again.";
const titleCase = (value: string) => value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());

function Metric({ label, value, icon: Icon, detail }: { label: string; value: number; icon: typeof UsersRound; detail: string }) {
  return <Card className="gap-0"><CardContent className="flex items-start justify-between gap-3 p-4"><div><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p><p className="mt-1 text-xs text-muted-foreground">{detail}</p></div><span className="grid size-9 place-items-center rounded-xl bg-primary/10 text-primary"><Icon className="size-4" aria-hidden="true" /></span></CardContent></Card>;
}

function PermissionToggle({ checked, onChange, label, disabled = false }: { checked: boolean; onChange: (checked: boolean) => void; label: string; disabled?: boolean }) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} aria-disabled={disabled} tabIndex={disabled ? -1 : undefined} onClick={() => { if (!disabled) onChange(!checked); }} className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${checked ? "bg-primary" : "bg-muted-foreground/25"} ${disabled ? "cursor-default opacity-80" : "cursor-pointer"}`}><span className={`size-5 rounded-full bg-white shadow-sm transition-transform ${checked ? "translate-x-[22px]" : "translate-x-0.5"}`} /></button>;
}

function PlatformPermissionMatrix({ groups, selected, readOnly, onChange }: {
  groups: Array<[string, PlatformPermission[]]>;
  selected: Set<string>;
  readOnly: boolean;
  onChange: (update: Set<string> | ((current: Set<string>) => Set<string>)) => void;
}) {
  const allPermissions = groups.flatMap(([, permissions]) => permissions);
  const permissionsForColumn = (column: typeof MATRIX_COLUMNS[number]) => allPermissions.filter((permission) => permissionBelongsToColumn(permission.action, column));
  const changeCodes = (codes: string[], checked: boolean) => onChange((current) => {
    const next = new Set(current);
    for (const code of codes) checked ? next.add(code) : next.delete(code);
    return next;
  });

  return <div className="overflow-hidden rounded-xl border bg-background">
    <div className="overflow-x-auto">
      <table className="w-full min-w-[960px] border-collapse text-left text-sm">
        <thead className="sticky top-0 z-10 bg-muted/60">
          <tr className="border-b">
            <th scope="col" className="w-[230px] px-4 py-3"><div className="flex items-center justify-between gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground"><span>Module</span><span className="text-[10px]">Full access</span></div></th>
            {MATRIX_COLUMNS.map((column) => {
              const codes = permissionsForColumn(column).map((permission) => permission.code);
              const count = codes.filter((code) => selected.has(code)).length;
              return <th key={column.key} scope="col" className={`px-3 py-2 text-center ${column.key === "OTHER" ? "min-w-[260px]" : "min-w-[92px]"}`}><div className="flex flex-col items-center gap-2"><span className="text-xs font-semibold text-muted-foreground">{column.label}</span>{codes.length ? <PermissionToggle checked={codes.length > 0 && count === codes.length} onChange={(checked) => changeCodes(codes, checked)} label={`${readOnly ? "Status of" : "Toggle all"} ${column.label} permissions`} disabled={readOnly} /> : <span className="h-6" />}</div></th>;
            })}
          </tr>
        </thead>
        <tbody>{groups.map(([module, permissions]) => { const moduleSelectedCount = permissions.filter((permission) => selected.has(permission.code)).length; return <tr key={module} className="border-b last:border-b-0 hover:bg-muted/20">
          <th scope="row" className="px-4 py-3 text-left"><div className="flex items-center justify-between gap-3"><div className="min-w-0"><span className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">{module.replaceAll("_", " ")}</span><span className="mt-0.5 block font-semibold">{titleCase(module)}</span><span className="mt-0.5 block text-[10px] font-normal tabular-nums text-muted-foreground">{moduleSelectedCount} / {permissions.length} enabled</span></div><div className="flex shrink-0 items-center justify-center" title={readOnly ? `Full access status for ${titleCase(module)}` : `Toggle every ${titleCase(module)} permission`}><PermissionToggle checked={permissions.length > 0 && moduleSelectedCount === permissions.length} onChange={(checked) => changeCodes(permissions.map((permission) => permission.code), checked)} label={`${readOnly ? "Full access status for" : "Full access to"} ${titleCase(module)}`} disabled={readOnly} /></div></div></th>
          {MATRIX_COLUMNS.map((column) => {
            const matches = permissions.filter((permission) => permissionBelongsToColumn(permission.action, column));
            return <td key={column.key} className="px-2 py-2 text-center"><div className={`flex min-h-9 flex-wrap items-center gap-1.5 ${column.key === "OTHER" ? "justify-start" : "justify-center"}`}>
              {matches.length === 0 ? <span aria-hidden="true" className="text-muted-foreground/40">—</span> : matches.map((permission) => {
                const checked = selected.has(permission.code);
                const toggle = <PermissionToggle checked={checked} onChange={(next) => changeCodes([permission.code], next)} label={`${module} ${permission.action}`} disabled={readOnly} />;
                return column.key === "OTHER" || column.key === "MANAGE" ? <span key={permission.code} className="inline-flex items-center gap-1.5 rounded-full border bg-background px-2 py-1"><span className="text-[11px]">{titleCase(permission.action)}</span>{toggle}</span> : <span key={permission.code}>{toggle}</span>;
              })}
            </div></td>;
          })}
        </tr>; })}</tbody>
      </table>
    </div>
  </div>;
}

export function PlatformTeamPanel() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState("people");
  const [search, setSearch] = useState("");
  const [userStatusFilter, setUserStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [newUserOpen, setNewUserOpen] = useState(false);
  const [newUserName, setNewUserName] = useState("");
  const [newUserEmail, setNewUserEmail] = useState("");
  const [newUserRoleId, setNewUserRoleId] = useState("");
  const [selectedUser, setSelectedUser] = useState<PlatformTeamUser | null>(null);
  const [userViewOpen, setUserViewOpen] = useState(false);
  const [userEditOpen, setUserEditOpen] = useState(false);
  const [editUserName, setEditUserName] = useState("");
  const [editUserRoleId, setEditUserRoleId] = useState("");
  const [roleEditor, setRoleEditor] = useState<"new" | string | null>(null);
  const [roleReadOnly, setRoleReadOnly] = useState(false);
  const [roleNameBn, setRoleNameBn] = useState("");
  const [roleNameEn, setRoleNameEn] = useState("");
  const [roleCode, setRoleCode] = useState("");
  const [roleDescription, setRoleDescription] = useState("");
  const [checkedPermissions, setCheckedPermissions] = useState<Set<string>>(new Set());

  const usersQuery = useQuery({ queryKey: [...queryBase, "users", search], queryFn: () => listPlatformTeamUsers(search) });
  const rolesQuery = useQuery({ queryKey: [...queryBase, "roles"], queryFn: listPlatformTeamRoles });
  const permissionsQuery = useQuery({ queryKey: [...queryBase, "permissions"], queryFn: listPlatformPermissions });
  const detailQuery = useQuery({ queryKey: [...queryBase, "role", roleEditor], queryFn: () => getPlatformTeamRole(roleEditor!), enabled: roleEditor !== null && roleEditor !== "new" });
  const permissionGroups = useMemo(() => {
    const groups = new Map<string, PlatformPermission[]>();
    for (const permission of permissionsQuery.data ?? []) groups.set(permission.module, [...(groups.get(permission.module) ?? []), permission]);
    return [...groups.entries()].map(([module, permissions]) => [module, permissions.sort((a, b) => a.action.localeCompare(b.action))] as [string, PlatformPermission[]]);
  }, [permissionsQuery.data]);

  useEffect(() => {
    if (roleEditor === "new") {
      setRoleNameBn(""); setRoleNameEn(""); setRoleCode(""); setRoleDescription(""); setCheckedPermissions(new Set());
    } else if (detailQuery.data && roleEditor === detailQuery.data.id) {
      setRoleNameBn(detailQuery.data.nameBn); setRoleNameEn(detailQuery.data.nameEn); setRoleCode(detailQuery.data.code);
      setRoleDescription(detailQuery.data.description ?? ""); setCheckedPermissions(new Set(detailQuery.data.permissionCodes));
    }
  }, [roleEditor, detailQuery.data]);

  async function refreshTeam() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: [...queryBase, "users"] }),
      queryClient.invalidateQueries({ queryKey: [...queryBase, "roles"] }),
    ]);
  }

  function openRole(roleId: string | "new", readOnly = false) {
    setRoleReadOnly(readOnly);
    setRoleEditor(roleId);
  }

  const createUserMutation = useMutation({
    mutationFn: createPlatformUser,
    onSuccess: async (user) => { toast.success("Verification email sent", { description: `An activation link was sent to ${user.email}.` }); setNewUserOpen(false); setNewUserName(""); setNewUserEmail(""); await refreshTeam(); },
    onError: async (error) => {
      if (error instanceof ApiError && error.code === "ERR_VERIFICATION_EMAIL") {
        setNewUserOpen(false);
        toast.error("Account created, but verification email failed", { description: "The account is still inactive. Use Resend verification after SMTP is available." });
      } else toast.error("User could not be created", { description: errorLabel(error) });
      await refreshTeam();
    },
  });
  const resendVerificationMutation = useMutation({ mutationFn: sendPlatformUserVerification, onSuccess: async () => { toast.success("Verification email sent again"); await refreshTeam(); }, onError: (error) => toast.error("Verification email could not be sent", { description: errorLabel(error) }) });
  const editUserMutation = useMutation({ mutationFn: ({ id, name, roleId }: { id: string; name: string; roleId: string }) => updatePlatformUser(id, { name, roleId }), onSuccess: async () => { toast.success("User updated"); setUserEditOpen(false); setSelectedUser(null); await refreshTeam(); }, onError: (error) => toast.error("User could not be updated", { description: errorLabel(error) }) });
  const deleteUserMutation = useMutation({ mutationFn: deletePlatformUser, onSuccess: async () => { toast.success("User deleted"); await refreshTeam(); }, onError: (error) => toast.error("User could not be deleted", { description: errorLabel(error) }) });
  const roleMutation = useMutation({
    mutationFn: () => savePlatformRole(roleEditor === "new" ? null : roleEditor, {
      ...(roleEditor === "new" ? { code: roleCode.trim().toLowerCase() } : {}),
      nameBn: roleNameBn.trim(), nameEn: roleNameEn.trim(), description: roleDescription.trim() || null, permissionCodes: [...checkedPermissions],
    }),
    onSuccess: async () => { toast.success(roleEditor === "new" ? "Role created" : "Role updated"); setRoleEditor(null); await refreshTeam(); },
    onError: (error) => toast.error("Role could not be saved", { description: errorLabel(error) }),
  });
  const deactivateRoleMutation = useMutation({ mutationFn: deactivatePlatformRole, onSuccess: async () => { toast.success("Role deactivated"); await refreshTeam(); }, onError: (error) => toast.error("Role could not be deactivated", { description: errorLabel(error) }) });
  const userStatusMutation = useMutation({ mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) => setPlatformUserActive(id, isActive), onSuccess: async (user) => { toast.success(user.isActive ? "Account activated" : "Account deactivated"); await refreshTeam(); }, onError: (error) => toast.error("Account status could not be changed", { description: errorLabel(error) }) });

  const activeUsers = usersQuery.data?.data.filter((user) => user.isActive).length ?? 0;
  const visibleUsers = useMemo(() => (usersQuery.data?.data ?? []).filter((user) => userStatusFilter === "all" || user.isActive === (userStatusFilter === "active")), [usersQuery.data, userStatusFilter]);
  const customRoles = rolesQuery.data?.filter((role) => !role.isSuperAdmin).length ?? 0;

  function submitNewUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!newUserRoleId) return;
    createUserMutation.mutate({ name: newUserName.trim(), email: newUserEmail.trim().toLowerCase(), roleId: newUserRoleId });
  }

  function submitEditUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedUser || selectedUser.role.isSuperAdmin || !editUserName.trim() || !editUserRoleId) return;
    editUserMutation.mutate({ id: selectedUser.id, name: editUserName.trim(), roleId: editUserRoleId });
  }

  async function confirmDeleteUser(user: PlatformTeamUser) {
    if (deleteUserMutation.isPending || user.role.isSuperAdmin) return;
    const result = await Swal.fire({ title: "Delete this user?", text: `${user.name} will be removed and signed out.`, icon: "warning", showCancelButton: true, confirmButtonText: "Delete user", cancelButtonText: "Cancel", confirmButtonColor: "#dc2626", reverseButtons: true, focusCancel: true });
    if (result.isConfirmed) deleteUserMutation.mutate(user.id);
  }

  function submitRole(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!roleNameBn.trim() || !roleNameEn.trim() || (roleEditor === "new" && !/^[a-z][a-z0-9_]{1,59}$/.test(roleCode.trim().toLowerCase()))) return;
    roleMutation.mutate();
  }

  async function confirmRoleDelete(role: PlatformRole) {
    if (deactivateRoleMutation.isPending) return;
    const result = await Swal.fire({
      title: "Delete this role?",
      text: `${role.nameEn} will be deactivated. Reassign any users with this role first.`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Delete role",
      cancelButtonText: "Cancel",
      confirmButtonColor: "#dc2626",
      reverseButtons: true,
      focusCancel: true,
    });
    if (result.isConfirmed) deactivateRoleMutation.mutate(role.id);
  }

  return (
    <div className="space-y-6">
      <section className="flex flex-col justify-between gap-5 rounded-2xl bg-primary p-6 text-primary-foreground sm:flex-row sm:items-center sm:p-8">
        <div><p className="text-xs font-semibold tracking-[0.15em] text-primary-foreground/70">PLATFORM ACCESS CONTROL</p><h1 className="mt-2 font-brand text-3xl">Platform team</h1><p className="mt-2 max-w-2xl text-sm text-primary-foreground/80">Manage platform accounts, roles and permissions.</p></div>
      </section>

      <section className="grid gap-3 sm:grid-cols-2" aria-label="Platform team summary">
        <Metric label="Active accounts" value={activeUsers} detail={`${usersQuery.data?.meta.total ?? 0} accounts total`} icon={UsersRound} />
        <Metric label="Custom roles" value={customRoles} detail={`${rolesQuery.data?.length ?? 0} active roles`} icon={ShieldCheck} />
      </section>

      <Tabs value={tab} onValueChange={(value) => setTab(String(value))}>
        <TabsList className="grid h-auto w-fit grid-cols-2 gap-1 rounded-xl bg-primary/5 p-1 sm:w-fit">
          <TabsTrigger value="people" className="h-9 min-w-36 gap-2 rounded-lg bg-primary/5 px-3 text-sm text-muted-foreground hover:bg-primary/10 focus-visible:border-transparent focus-visible:ring-0 data-active:border-border/70 data-active:bg-background data-active:text-primary data-active:shadow-sm [&[data-active]>span]:bg-primary [&[data-active]>span]:text-primary-foreground"><UsersRound className="size-4" />Team members<span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">{usersQuery.data?.meta.total ?? 0}</span></TabsTrigger><TabsTrigger value="roles" className="h-9 min-w-36 gap-2 rounded-lg bg-primary/5 px-3 text-sm text-muted-foreground hover:bg-primary/10 focus-visible:border-transparent focus-visible:ring-0 data-active:border-border/70 data-active:bg-background data-active:text-primary data-active:shadow-sm [&[data-active]>span]:bg-primary [&[data-active]>span]:text-primary-foreground"><ShieldCheck className="size-4" />Roles &amp; permissions<span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">{rolesQuery.data?.length ?? 0}</span></TabsTrigger>
        </TabsList>
        <TabsContent value="people" className="mt-4">
          <Card><CardHeader className="flex flex-col gap-3 border-b sm:flex-row sm:items-end sm:justify-between"><div><CardTitle>Platform accounts</CardTitle><CardDescription className="mt-1">Create users and assign a role. The user becomes active after email verification.</CardDescription></div><div className="flex flex-wrap gap-2"><div className="grid gap-2 sm:grid-cols-[minmax(15rem,1fr)_10rem]"><Input placeholder="Search name or email" aria-label="Search team members" value={search} onChange={(event) => setSearch(event.target.value)} /><NativeSelect aria-label="Filter accounts by status" value={userStatusFilter} onChange={(event) => setUserStatusFilter(event.target.value as typeof userStatusFilter)}><option value="all">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option></NativeSelect></div><Button size="sm" onClick={() => { setNewUserName(""); setNewUserEmail(""); setNewUserRoleId(rolesQuery.data?.[0]?.id ?? ""); setNewUserOpen(true); }} disabled={!rolesQuery.data?.length}><UserPlus /> New user</Button></div></CardHeader>
            <CardContent className="p-0">
              {usersQuery.isLoading ? <p className="p-6 text-sm text-muted-foreground">Loading platform accounts…</p> : null}
              {usersQuery.isError ? <p role="alert" className="p-6 text-sm text-destructive">{errorLabel(usersQuery.error)}</p> : null}
              {usersQuery.data && visibleUsers.length === 0 ? <p className="p-8 text-center text-sm text-muted-foreground">No platform accounts match these filters.</p> : null}
              {usersQuery.data && visibleUsers.length > 0 ? <div className="overflow-x-auto"><table className="w-full min-w-[72rem] text-left text-sm"><thead className="bg-muted/50 text-xs text-muted-foreground"><tr><th className="px-5 py-3 font-medium">Member</th><th className="px-4 py-3 font-medium">Role</th><th className="px-4 py-3 font-medium">Last login</th><th className="px-4 py-3 font-medium">Status</th><th className="px-5 py-3 text-right font-medium">Actions</th></tr></thead><tbody>{visibleUsers.map((user) => <tr key={user.id} className="border-t border-border/70 hover:bg-muted/30">
                <td className="px-5 py-3"><div className="flex items-center gap-3"><span className="grid size-9 place-items-center rounded-full bg-primary/10 text-primary"><UserRound className="size-4" /></span><span><span className="block font-medium">{user.name}</span><span className="block text-xs text-muted-foreground">{user.email}</span></span></div></td>
                <td className="px-4 py-3"><span className="inline-flex rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">{user.role.nameEn}</span></td>
                <td className="px-4 py-3 text-xs text-muted-foreground">{dateLabel(user.lastLoginAt)}</td>
                <td className="px-4 py-3"><span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${user.isActive ? "bg-status-success-bg text-status-success-fg" : user.verificationPending ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}><span className={`size-1.5 rounded-full ${user.isActive ? "bg-status-success-fg" : "bg-muted-foreground"}`} />{user.isActive ? "Active" : user.verificationPending ? "Pending verification" : "Inactive"}</span></td>
                <td className="px-5 py-3"><div className="flex justify-end gap-1.5">{user.role.isSuperAdmin ? <Button variant="ghost" size="sm" onClick={() => { setSelectedUser(user); setUserViewOpen(true); }}><Eye /> View</Button> : <>{user.verificationPending ? <Button variant="ghost" size="sm" disabled={resendVerificationMutation.isPending} onClick={() => resendVerificationMutation.mutate(user.id)}>Resend verification</Button> : <Button variant="ghost" size="sm" className="text-amber-700" disabled={userStatusMutation.isPending} onClick={() => userStatusMutation.mutate({ id: user.id, isActive: !user.isActive })}>{user.isActive ? <><Ban /> Deactivate</> : <><BadgeCheck /> Activate</>}</Button>}<Button variant="ghost" size="sm" onClick={() => { setSelectedUser(user); setUserViewOpen(true); }}><Eye /> View</Button><Button variant="outline" size="sm" onClick={() => { setSelectedUser(user); setEditUserName(user.name); setEditUserRoleId(user.role.id); setUserEditOpen(true); }}><Pencil /> Edit</Button><Button variant="ghost" size="sm" className="text-destructive hover:bg-destructive/10" onClick={() => confirmDeleteUser(user)}><Trash2 /> Delete</Button></>}</div></td>
              </tr>)}</tbody></table><p className="border-t px-5 py-3 text-xs text-muted-foreground">Showing {visibleUsers.length} of {usersQuery.data.meta.total} platform accounts</p></div> : null}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="roles" className="mt-4">
          <Card className="overflow-hidden"><CardHeader className="flex flex-col gap-3 border-b sm:flex-row sm:items-end sm:justify-between"><div><CardTitle>Roles &amp; permissions</CardTitle><CardDescription className="mt-1">Super Admin bypasses permission checks. Other roles can access only the operations selected below.</CardDescription></div><Button onClick={() => openRole("new")}><Plus /> New role</Button></CardHeader><CardContent className="p-0">
            {rolesQuery.isLoading ? <p className="p-6 text-sm text-muted-foreground">Loading platform roles…</p> : null}{rolesQuery.isError ? <p role="alert" className="p-6 text-sm text-destructive">{errorLabel(rolesQuery.error)}</p> : null}
            {rolesQuery.data?.length ? <div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-sm"><thead className="bg-muted/50 text-xs uppercase tracking-wide text-muted-foreground"><tr><th className="px-5 py-3 font-semibold">Role</th><th className="px-4 py-3 font-semibold">Description</th><th className="px-4 py-3 text-center font-semibold">Users</th><th className="px-4 py-3 font-semibold">Permissions</th><th className="px-5 py-3 text-right font-semibold">Actions</th></tr></thead><tbody>{rolesQuery.data.map((role) => <tr key={role.id} className="border-t border-border/70 hover:bg-muted/20"><td className="px-5 py-4"><div className="flex items-center gap-2"><span className="grid size-9 place-items-center rounded-lg bg-secondary text-secondary-foreground"><ShieldCheck className="size-4" /></span><div><p className="font-semibold">{role.nameEn}</p><p className="text-xs text-muted-foreground">{role.code}</p></div><span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${role.isSuperAdmin ? "bg-accent/30 text-foreground" : "bg-secondary text-secondary-foreground"}`}>{role.isSuperAdmin ? "Full access" : "Custom"}</span></div></td><td className="max-w-[28rem] px-4 py-4 text-muted-foreground">{role.isSuperAdmin ? "Bypasses all permission checks." : role.description || "No description"}</td><td className="px-4 py-4 text-center tabular-nums">{role._count?.platformUsersByRole ?? 0}</td><td className="px-4 py-4">{role.isSuperAdmin ? <span className="text-sm font-medium">All permissions</span> : <span className="text-sm">{role._count?.platformRolePermissionsByRole ?? 0} selected</span>}</td><td className="px-5 py-4"><div className="flex justify-end gap-2"><Button variant="ghost" size="sm" onClick={() => openRole(role.id, true)}><Eye /> View</Button>{!role.isSuperAdmin ? <><Button variant="outline" size="sm" onClick={() => openRole(role.id)}><Pencil /> Edit</Button><Button variant="ghost" size="sm" className="text-destructive hover:bg-destructive/10" onClick={() => confirmRoleDelete(role)}><Trash2 /> Delete</Button></> : null}</div></td></tr>)}</tbody></table></div> : !rolesQuery.isLoading && !rolesQuery.isError ? <p className="p-8 text-center text-sm text-muted-foreground">No platform roles found.</p> : null}
          </CardContent></Card>
        </TabsContent>

      </Tabs>

      <Dialog open={newUserOpen} onOpenChange={(open) => { if (!open && !createUserMutation.isPending) setNewUserOpen(false); }}><DialogContent className="sm:max-w-xl"><DialogHeader><DialogTitle>Create platform user</DialogTitle><DialogDescription>A verification email will be sent. The account remains inactive until the user verifies their email and creates a password.</DialogDescription></DialogHeader><form id="platform-user-create-form" className="space-y-4" onSubmit={submitNewUser}><FormField id="platform-user-name" label="Full name" required><Input id="platform-user-name" autoComplete="name" value={newUserName} onChange={(event) => setNewUserName(event.target.value)} minLength={2} maxLength={120} required /></FormField><FormField id="platform-user-email" label="Email address" required><Input id="platform-user-email" type="email" autoComplete="email" value={newUserEmail} onChange={(event) => setNewUserEmail(event.target.value)} maxLength={254} required /></FormField><fieldset className="space-y-2"><legend className="text-sm font-medium">Choose one role <span className="text-destructive">*</span></legend>{(rolesQuery.data ?? []).map((role) => <label key={role.id} className="flex cursor-pointer items-center gap-3 rounded-lg border border-border px-3 py-2.5 text-sm hover:bg-muted/40"><input type="checkbox" checked={newUserRoleId === role.id} onChange={(event) => setNewUserRoleId(event.target.checked ? role.id : "")} className="size-4 accent-primary" /><span className="flex-1">{role.nameEn}{role.isSuperAdmin ? " · Full access" : ""}</span></label>)}</fieldset></form><DialogFooter><Button type="button" variant="outline" onClick={() => setNewUserOpen(false)} disabled={createUserMutation.isPending}>Cancel</Button><Button form="platform-user-create-form" type="submit" disabled={createUserMutation.isPending || !newUserRoleId}>{createUserMutation.isPending ? "Sending…" : "Send verification email"}<UserPlus /></Button></DialogFooter></DialogContent></Dialog>

      <Dialog open={userViewOpen} onOpenChange={(open) => { setUserViewOpen(open); if (!open) setSelectedUser(null); }}><DialogContent className="sm:max-w-lg"><DialogHeader><DialogTitle>{selectedUser?.name ?? "User details"}</DialogTitle><DialogDescription>Platform account information.</DialogDescription></DialogHeader>{selectedUser ? <dl className="grid gap-3 rounded-xl border bg-muted/20 p-4 text-sm"><div><dt className="text-xs text-muted-foreground">Email</dt><dd className="mt-1 font-medium">{selectedUser.email}</dd></div><div><dt className="text-xs text-muted-foreground">Role</dt><dd className="mt-1 font-medium">{selectedUser.role.nameEn}</dd></div><div><dt className="text-xs text-muted-foreground">Status</dt><dd className="mt-1 font-medium">{selectedUser.isActive ? "Active" : selectedUser.verificationPending ? "Pending verification" : "Inactive"}</dd></div><div><dt className="text-xs text-muted-foreground">Last login</dt><dd className="mt-1 font-medium">{dateLabel(selectedUser.lastLoginAt)}</dd></div></dl> : null}<DialogFooter><Button type="button" variant="outline" onClick={() => { setUserViewOpen(false); setSelectedUser(null); }}>Close</Button></DialogFooter></DialogContent></Dialog>

      <Dialog open={userEditOpen} onOpenChange={(open) => { if (!open && !editUserMutation.isPending) { setUserEditOpen(false); setSelectedUser(null); } }}><DialogContent className="sm:max-w-xl"><DialogHeader><DialogTitle>Edit platform user</DialogTitle><DialogDescription>Update the user's name and role. Role changes sign out existing sessions.</DialogDescription></DialogHeader><form id="platform-user-edit-form" className="space-y-4" onSubmit={submitEditUser}><FormField id="platform-user-edit-name" label="Full name" required><Input id="platform-user-edit-name" value={editUserName} onChange={(event) => setEditUserName(event.target.value)} minLength={2} maxLength={120} required /></FormField><p className="text-sm text-muted-foreground">{selectedUser?.email}</p><fieldset className="space-y-2"><legend className="text-sm font-medium">Choose one role <span className="text-destructive">*</span></legend>{selectedUser?.verificationPending ? <p className="text-xs text-muted-foreground">Role can be changed after email verification.</p> : null}{(rolesQuery.data ?? []).map((role) => <label key={role.id} className={`flex items-center gap-3 rounded-lg border border-border px-3 py-2.5 text-sm ${selectedUser?.verificationPending ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:bg-muted/40"}`}><input type="checkbox" checked={editUserRoleId === role.id} disabled={selectedUser?.verificationPending} onChange={(event) => setEditUserRoleId(event.target.checked ? role.id : "")} className="size-4 accent-primary" /><span className="flex-1">{role.nameEn}{role.isSuperAdmin ? " · Full access" : ""}</span></label>)}</fieldset></form><DialogFooter><Button type="button" variant="outline" onClick={() => { setUserEditOpen(false); setSelectedUser(null); }} disabled={editUserMutation.isPending}>Cancel</Button><Button form="platform-user-edit-form" type="submit" disabled={editUserMutation.isPending || !editUserName.trim() || !editUserRoleId}>{editUserMutation.isPending ? "Saving…" : "Save changes"}<Pencil /></Button></DialogFooter></DialogContent></Dialog>

      <Dialog open={roleEditor !== null} onOpenChange={(open) => { if (!open && !roleMutation.isPending) setRoleEditor(null); }}><DialogContent className="flex h-[90vh] max-h-[94vh] w-[96vw] max-w-none flex-col gap-0 overflow-hidden p-0 sm:max-w-[1600px]"><DialogHeader className="shrink-0 border-b px-6 py-5"><DialogTitle className="text-xl">{roleEditor === "new" ? "Create platform role" : roleReadOnly ? `View ${detailQuery.data?.nameEn ?? "platform role"}` : `Edit ${detailQuery.data?.nameEn ?? "platform role"}`}</DialogTitle><DialogDescription>Choose exactly which platform operations this role can access. Super Admin is the only role that bypasses permission checks.</DialogDescription></DialogHeader>
        {roleEditor !== "new" && detailQuery.isLoading ? <p className="flex-1 py-10 text-center text-sm text-muted-foreground">Loading role permissions…</p> : roleEditor !== "new" && detailQuery.isError ? <p role="alert" className="flex-1 px-6 py-8 text-sm text-destructive">{errorLabel(detailQuery.error)}</p> : <form id="platform-role-form" className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5" onSubmit={submitRole}>
          <div className="grid gap-4 md:grid-cols-2"><FormField id="platform-role-name-en" label="Role name" required><Input id="platform-role-name-en" value={roleNameEn} onChange={(event) => setRoleNameEn(event.target.value)} disabled={roleReadOnly} required minLength={2} maxLength={100} placeholder="e.g. Operations Manager" /></FormField><FormField id="platform-role-description" label="Description (optional)"><Input id="platform-role-description" value={roleDescription} onChange={(event) => setRoleDescription(event.target.value)} disabled={roleReadOnly} maxLength={500} placeholder="What this role is for" /></FormField>{roleEditor === "new" ? <FormField id="platform-role-code" label="Role code" required hint="Lowercase letters, numbers and underscores."><Input id="platform-role-code" value={roleCode} onChange={(event) => setRoleCode(event.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))} required pattern="[a-z][a-z0-9_]{1,59}" placeholder="operations_manager" /></FormField> : null}</div>
          {detailQuery.data?.isSuperAdmin ? <div className="rounded-xl border border-primary/20 bg-primary/5 p-5"><p className="font-semibold">Full system access</p><p className="mt-1 text-sm text-muted-foreground">Super Admin bypasses every permission check. This system role is protected and cannot be edited.</p></div> : <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-muted/20 px-4 py-3"><div><h3 className="font-semibold">Permission matrix</h3><p className="text-sm text-muted-foreground">{checkedPermissions.size} of {permissionsQuery.data?.length ?? 0} permissions selected</p></div>{!roleReadOnly ? <label className="flex cursor-pointer items-center gap-3 text-sm font-medium">Select all<PermissionToggle checked={checkedPermissions.size > 0 && checkedPermissions.size === (permissionsQuery.data?.length ?? 0)} onChange={(checked) => setCheckedPermissions(checked ? new Set((permissionsQuery.data ?? []).map((permission) => permission.code)) : new Set())} label="Select all permissions" /></label> : null}</div>
            {permissionsQuery.isLoading ? <p className="py-6 text-sm text-muted-foreground">Loading permission catalog…</p> : permissionsQuery.isError ? <p role="alert" className="text-sm text-destructive">{errorLabel(permissionsQuery.error)}</p> : <PlatformPermissionMatrix groups={permissionGroups} selected={checkedPermissions} readOnly={roleReadOnly} onChange={setCheckedPermissions} />}
          </>}
        </form>}
        <DialogFooter className="shrink-0 justify-between border-t bg-background px-6 py-4"><Button type="button" variant="outline" onClick={() => setRoleEditor(null)} disabled={roleMutation.isPending}><X /> {roleReadOnly ? "Close" : "Cancel"}</Button>{!roleReadOnly && !detailQuery.data?.isSuperAdmin ? <Button form="platform-role-form" type="submit" disabled={roleMutation.isPending || (roleEditor !== "new" && !detailQuery.data)}>{roleMutation.isPending ? "Saving…" : roleEditor === "new" ? "Create role" : "Save changes"}<ShieldCheck /></Button> : null}</DialogFooter>
      </DialogContent></Dialog>

    </div>
  );
}

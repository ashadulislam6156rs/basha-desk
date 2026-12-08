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
  { key: "LIST", label: "তালিকা", actions: ["LIST"] },
  { key: "VIEW", label: "দেখা", actions: ["VIEW"] },
  { key: "CREATE", label: "তৈরি", actions: ["CREATE"] },
  { key: "UPDATE", label: "হালনাগাদ", actions: ["EDIT", "UPDATE"] },
  { key: "DELETE", label: "মুছে ফেলা", actions: ["DELETE"] },
  { key: "MANAGE", label: "পরিচালনা", actions: ["ARCHIVE", "RESTORE", "APPROVE", "VOID"] },
  { key: "OTHER", label: "অন্যান্য", actions: [] },
] as const;
const permissionBelongsToColumn = (action: string, column: typeof MATRIX_COLUMNS[number]) => {
  const columnActions: readonly string[] = column.actions;
  return column.key === "OTHER" ? !CRUD_ACTIONS.has(action) : columnActions.includes(action);
};
const dateLabel = (value: string | null) => value ? new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)) : "কখনো নয়";
const errorLabel = (error: unknown) => error instanceof ApiError ? error.message : "কিছু ভুল হয়েছে। আবার চেষ্টা করুন।";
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
            <th scope="col" className="w-[230px] px-4 py-3"><div className="flex items-center justify-between gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground"><span>মডিউল</span><span className="text-[10px]">পূর্ণ অ্যাক্সেস</span></div></th>
            {MATRIX_COLUMNS.map((column) => {
              const codes = permissionsForColumn(column).map((permission) => permission.code);
              const count = codes.filter((code) => selected.has(code)).length;
              return <th key={column.key} scope="col" className={`px-3 py-2 text-center ${column.key === "OTHER" ? "min-w-[260px]" : "min-w-[92px]"}`}><div className="flex flex-col items-center gap-2"><span className="text-xs font-semibold text-muted-foreground">{column.label}</span>{codes.length ? <PermissionToggle checked={codes.length > 0 && count === codes.length} onChange={(checked) => changeCodes(codes, checked)} label={`${column.label} অনুমতি ${readOnly ? "অবস্থা" : "সব চালু/বন্ধ"}`} disabled={readOnly} /> : <span className="h-6" />}</div></th>;
            })}
          </tr>
        </thead>
        <tbody>{groups.map(([module, permissions]) => { const moduleSelectedCount = permissions.filter((permission) => selected.has(permission.code)).length; return <tr key={module} className="border-b last:border-b-0 hover:bg-muted/20">
          <th scope="row" className="px-4 py-3 text-left"><div className="flex items-center justify-between gap-3"><div className="min-w-0"><span className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">{module.replaceAll("_", " ")}</span><span className="mt-0.5 block font-semibold">{titleCase(module)}</span><span className="mt-0.5 block text-[10px] font-normal tabular-nums text-muted-foreground">{moduleSelectedCount} / {permissions.length} চালু</span></div><div className="flex shrink-0 items-center justify-center" title={readOnly ? `${titleCase(module)} পূর্ণ অ্যাক্সেসের অবস্থা` : `${titleCase(module)}-এর সব অনুমতি চালু/বন্ধ`}><PermissionToggle checked={permissions.length > 0 && moduleSelectedCount === permissions.length} onChange={(checked) => changeCodes(permissions.map((permission) => permission.code), checked)} label={`${titleCase(module)} ${readOnly ? "পূর্ণ অ্যাক্সেসের অবস্থা" : "পূর্ণ অ্যাক্সেস"}`} disabled={readOnly} /></div></div></th>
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
    onSuccess: async (user) => { toast.success("ভেরিফিকেশন ইমেইল পাঠানো হয়েছে", { description: `${user.email} ঠিকানায় অ্যাক্টিভেশন লিংক পাঠানো হয়েছে।` }); setNewUserOpen(false); setNewUserName(""); setNewUserEmail(""); await refreshTeam(); },
    onError: async (error) => {
      if (error instanceof ApiError && error.code === "ERR_VERIFICATION_EMAIL") {
        setNewUserOpen(false);
        toast.error("অ্যাকাউন্ট তৈরি হয়েছে, কিন্তু ভেরিফিকেশন ইমেইল পাঠানো যায়নি", { description: "অ্যাকাউন্টটি এখনও নিষ্ক্রিয়। SMTP চালু হলে \"আবার ভেরিফিকেশন পাঠান\" ব্যবহার করুন।" });
      } else toast.error("ব্যবহারকারী তৈরি করা যায়নি", { description: errorLabel(error) });
      await refreshTeam();
    },
  });
  const resendVerificationMutation = useMutation({ mutationFn: sendPlatformUserVerification, onSuccess: async () => { toast.success("ভেরিফিকেশন ইমেইল আবার পাঠানো হয়েছে"); await refreshTeam(); }, onError: (error) => toast.error("ভেরিফিকেশন ইমেইল পাঠানো যায়নি", { description: errorLabel(error) }) });
  const editUserMutation = useMutation({ mutationFn: ({ id, name, roleId }: { id: string; name: string; roleId: string }) => updatePlatformUser(id, { name, roleId }), onSuccess: async () => { toast.success("ব্যবহারকারী হালনাগাদ হয়েছে"); setUserEditOpen(false); setSelectedUser(null); await refreshTeam(); }, onError: (error) => toast.error("ব্যবহারকারী হালনাগাদ করা যায়নি", { description: errorLabel(error) }) });
  const deleteUserMutation = useMutation({ mutationFn: deletePlatformUser, onSuccess: async () => { toast.success("ব্যবহারকারী মুছে ফেলা হয়েছে"); await refreshTeam(); }, onError: (error) => toast.error("ব্যবহারকারী মুছে ফেলা যায়নি", { description: errorLabel(error) }) });
  const roleMutation = useMutation({
    mutationFn: () => savePlatformRole(roleEditor === "new" ? null : roleEditor, {
      ...(roleEditor === "new" ? { code: roleCode.trim().toLowerCase() } : {}),
      nameBn: roleNameBn.trim(), nameEn: roleNameEn.trim(), description: roleDescription.trim() || null, permissionCodes: [...checkedPermissions],
    }),
    onSuccess: async () => { toast.success(roleEditor === "new" ? "রোল তৈরি হয়েছে" : "রোল হালনাগাদ হয়েছে"); setRoleEditor(null); await refreshTeam(); },
    onError: (error) => toast.error("রোল সংরক্ষণ করা যায়নি", { description: errorLabel(error) }),
  });
  const deactivateRoleMutation = useMutation({ mutationFn: deactivatePlatformRole, onSuccess: async () => { toast.success("রোল নিষ্ক্রিয় করা হয়েছে"); await refreshTeam(); }, onError: (error) => toast.error("রোল নিষ্ক্রিয় করা যায়নি", { description: errorLabel(error) }) });
  const userStatusMutation = useMutation({ mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) => setPlatformUserActive(id, isActive), onSuccess: async (user) => { toast.success(user.isActive ? "অ্যাকাউন্ট সক্রিয় হয়েছে" : "অ্যাকাউন্ট নিষ্ক্রিয় হয়েছে"); await refreshTeam(); }, onError: (error) => toast.error("অ্যাকাউন্টের অবস্থা পরিবর্তন করা যায়নি", { description: errorLabel(error) }) });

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
    const result = await Swal.fire({ title: "এই ব্যবহারকারী মুছবেন?", text: `${user.name}-কে সরিয়ে লগআউট করা হবে।`, icon: "warning", showCancelButton: true, confirmButtonText: "ব্যবহারকারী মুছুন", cancelButtonText: "বাতিল", confirmButtonColor: "#dc2626", reverseButtons: true, focusCancel: true });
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
      title: "এই রোল মুছবেন?",
      text: `${role.nameEn} নিষ্ক্রিয় করা হবে। আগে এই রোলের ব্যবহারকারীদের অন্য রোলে দিন।`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "রোল মুছুন",
      cancelButtonText: "বাতিল",
      confirmButtonColor: "#dc2626",
      reverseButtons: true,
      focusCancel: true,
    });
    if (result.isConfirmed) deactivateRoleMutation.mutate(role.id);
  }

  return (
    <div className="space-y-6">
      <section className="flex flex-col justify-between gap-5 rounded-2xl bg-primary p-6 text-primary-foreground sm:flex-row sm:items-center sm:p-8">
        <div><p className="text-xs font-semibold tracking-[0.15em] text-primary-foreground/70">প্ল্যাটফর্ম অ্যাক্সেস নিয়ন্ত্রণ</p><h1 className="mt-2 font-brand text-3xl">প্ল্যাটফর্ম টিম</h1><p className="mt-2 max-w-2xl text-sm text-primary-foreground/80">প্ল্যাটফর্মের অ্যাকাউন্ট, রোল ও অনুমতি পরিচালনা করুন।</p></div>
      </section>

      <section className="grid gap-3 sm:grid-cols-2" aria-label="প্ল্যাটফর্ম টিমের সারাংশ">
        <Metric label="সক্রিয় অ্যাকাউন্ট" value={activeUsers} detail={`মোট ${usersQuery.data?.meta.total ?? 0}টি অ্যাকাউন্ট`} icon={UsersRound} />
        <Metric label="কাস্টম রোল" value={customRoles} detail={`${rolesQuery.data?.length ?? 0}টি সক্রিয় রোল`} icon={ShieldCheck} />
      </section>

      <Tabs value={tab} onValueChange={(value) => setTab(String(value))}>
        <TabsList className="grid h-auto w-fit grid-cols-2 gap-1 rounded-xl bg-primary/5 p-1 sm:w-fit">
          <TabsTrigger value="people" className="h-9 min-w-36 gap-2 rounded-lg bg-primary/5 px-3 text-sm text-muted-foreground hover:bg-primary/10 focus-visible:border-transparent focus-visible:ring-0 data-active:border-border/70 data-active:bg-background data-active:text-primary data-active:shadow-sm [&[data-active]>span]:bg-primary [&[data-active]>span]:text-primary-foreground"><UsersRound className="size-4" />টিম সদস্য<span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">{usersQuery.data?.meta.total ?? 0}</span></TabsTrigger><TabsTrigger value="roles" className="h-9 min-w-36 gap-2 rounded-lg bg-primary/5 px-3 text-sm text-muted-foreground hover:bg-primary/10 focus-visible:border-transparent focus-visible:ring-0 data-active:border-border/70 data-active:bg-background data-active:text-primary data-active:shadow-sm [&[data-active]>span]:bg-primary [&[data-active]>span]:text-primary-foreground"><ShieldCheck className="size-4" />রোল ও অনুমতি<span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">{rolesQuery.data?.length ?? 0}</span></TabsTrigger>
        </TabsList>
        <TabsContent value="people" className="mt-4">
          <Card><CardHeader className="flex flex-col gap-3 border-b sm:flex-row sm:items-end sm:justify-between"><div><CardTitle>প্ল্যাটফর্ম অ্যাকাউন্ট</CardTitle><CardDescription className="mt-1">ব্যবহারকারী তৈরি করে রোল দিন। ইমেইল ভেরিফাই করলে ব্যবহারকারী সক্রিয় হবে।</CardDescription></div><div className="flex flex-wrap gap-2"><div className="grid gap-2 sm:grid-cols-[minmax(15rem,1fr)_10rem]"><Input placeholder="নাম বা ইমেইল খুঁজুন" aria-label="টিম সদস্য খুঁজুন" value={search} onChange={(event) => setSearch(event.target.value)} /><NativeSelect aria-label="অবস্থা অনুযায়ী অ্যাকাউন্ট ফিল্টার" value={userStatusFilter} onChange={(event) => setUserStatusFilter(event.target.value as typeof userStatusFilter)}><option value="all">সব অবস্থা</option><option value="active">সক্রিয়</option><option value="inactive">নিষ্ক্রিয়</option></NativeSelect></div><Button size="sm" onClick={() => { setNewUserName(""); setNewUserEmail(""); setNewUserRoleId(rolesQuery.data?.[0]?.id ?? ""); setNewUserOpen(true); }} disabled={!rolesQuery.data?.length}><UserPlus /> নতুন ব্যবহারকারী</Button></div></CardHeader>
            <CardContent className="p-0">
              {usersQuery.isLoading ? <p className="p-6 text-sm text-muted-foreground">প্ল্যাটফর্ম অ্যাকাউন্ট লোড হচ্ছে…</p> : null}
              {usersQuery.isError ? <p role="alert" className="p-6 text-sm text-destructive">{errorLabel(usersQuery.error)}</p> : null}
              {usersQuery.data && visibleUsers.length === 0 ? <p className="p-8 text-center text-sm text-muted-foreground">এই ফিল্টারে কোনো প্ল্যাটফর্ম অ্যাকাউন্ট মেলেনি।</p> : null}
              {usersQuery.data && visibleUsers.length > 0 ? <div className="overflow-x-auto"><table className="w-full min-w-[72rem] text-left text-sm"><thead className="bg-muted/50 text-xs text-muted-foreground"><tr><th className="px-5 py-3 font-medium">সদস্য</th><th className="px-4 py-3 font-medium">রোল</th><th className="px-4 py-3 font-medium">সর্বশেষ লগইন</th><th className="px-4 py-3 font-medium">অবস্থা</th><th className="px-5 py-3 text-right font-medium">কার্যক্রম</th></tr></thead><tbody>{visibleUsers.map((user) => <tr key={user.id} className="border-t border-border/70 hover:bg-muted/30">
                <td className="px-5 py-3"><div className="flex items-center gap-3"><span className="grid size-9 place-items-center rounded-full bg-primary/10 text-primary"><UserRound className="size-4" /></span><span><span className="block font-medium">{user.name}</span><span className="block text-xs text-muted-foreground">{user.email}</span></span></div></td>
                <td className="px-4 py-3"><span className="inline-flex rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">{user.role.nameEn}</span></td>
                <td className="px-4 py-3 text-xs text-muted-foreground">{dateLabel(user.lastLoginAt)}</td>
                <td className="px-4 py-3"><span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${user.isActive ? "bg-status-success-bg text-status-success-fg" : user.verificationPending ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}><span className={`size-1.5 rounded-full ${user.isActive ? "bg-status-success-fg" : "bg-muted-foreground"}`} />{user.isActive ? "সক্রিয়" : user.verificationPending ? "ভেরিফিকেশন বাকি" : "নিষ্ক্রিয়"}</span></td>
                <td className="px-5 py-3"><div className="flex justify-end gap-1.5">{user.role.isSuperAdmin ? <Button variant="ghost" size="sm" onClick={() => { setSelectedUser(user); setUserViewOpen(true); }}><Eye /> দেখুন</Button> : <>{user.verificationPending ? <Button variant="ghost" size="sm" disabled={resendVerificationMutation.isPending} onClick={() => resendVerificationMutation.mutate(user.id)}>আবার ভেরিফিকেশন পাঠান</Button> : <Button variant="ghost" size="sm" className="text-amber-700" disabled={userStatusMutation.isPending} onClick={() => userStatusMutation.mutate({ id: user.id, isActive: !user.isActive })}>{user.isActive ? <><Ban /> নিষ্ক্রিয় করুন</> : <><BadgeCheck /> সক্রিয় করুন</>}</Button>}<Button variant="ghost" size="sm" onClick={() => { setSelectedUser(user); setUserViewOpen(true); }}><Eye /> দেখুন</Button><Button variant="outline" size="sm" onClick={() => { setSelectedUser(user); setEditUserName(user.name); setEditUserRoleId(user.role.id); setUserEditOpen(true); }}><Pencil /> সম্পাদনা</Button><Button variant="ghost" size="sm" className="text-destructive hover:bg-destructive/10" onClick={() => confirmDeleteUser(user)}><Trash2 /> মুছুন</Button></>}</div></td>
              </tr>)}</tbody></table><p className="border-t px-5 py-3 text-xs text-muted-foreground">{usersQuery.data.meta.total}টির মধ্যে {visibleUsers.length}টি প্ল্যাটফর্ম অ্যাকাউন্ট দেখানো হচ্ছে</p></div> : null}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="roles" className="mt-4">
          <Card className="overflow-hidden"><CardHeader className="flex flex-col gap-3 border-b sm:flex-row sm:items-end sm:justify-between"><div><CardTitle>রোল ও অনুমতি</CardTitle><CardDescription className="mt-1">Super Admin-এর জন্য অনুমতি যাচাই প্রযোজ্য নয়। অন্য রোলগুলো শুধু নির্বাচিত কাজগুলো করতে পারবে।</CardDescription></div><Button onClick={() => openRole("new")}><Plus /> নতুন রোল</Button></CardHeader><CardContent className="p-0">
            {rolesQuery.isLoading ? <p className="p-6 text-sm text-muted-foreground">প্ল্যাটফর্ম রোল লোড হচ্ছে…</p> : null}{rolesQuery.isError ? <p role="alert" className="p-6 text-sm text-destructive">{errorLabel(rolesQuery.error)}</p> : null}
            {rolesQuery.data?.length ? <div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-sm"><thead className="bg-muted/50 text-xs uppercase tracking-wide text-muted-foreground"><tr><th className="px-5 py-3 font-semibold">রোল</th><th className="px-4 py-3 font-semibold">বিবরণ</th><th className="px-4 py-3 text-center font-semibold">ব্যবহারকারী</th><th className="px-4 py-3 font-semibold">অনুমতি</th><th className="px-5 py-3 text-right font-semibold">কার্যক্রম</th></tr></thead><tbody>{rolesQuery.data.map((role) => <tr key={role.id} className="border-t border-border/70 hover:bg-muted/20"><td className="px-5 py-4"><div className="flex items-center gap-2"><span className="grid size-9 place-items-center rounded-lg bg-secondary text-secondary-foreground"><ShieldCheck className="size-4" /></span><div><p className="font-semibold">{role.nameEn}</p><p className="text-xs text-muted-foreground">{role.code}</p></div><span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${role.isSuperAdmin ? "bg-accent/30 text-foreground" : "bg-secondary text-secondary-foreground"}`}>{role.isSuperAdmin ? "পূর্ণ অ্যাক্সেস" : "কাস্টম"}</span></div></td><td className="max-w-[28rem] px-4 py-4 text-muted-foreground">{role.isSuperAdmin ? "সব অনুমতি যাচাই এড়িয়ে চলে।" : role.description || "কোনো বিবরণ নেই"}</td><td className="px-4 py-4 text-center tabular-nums">{role._count?.platformUsersByRole ?? 0}</td><td className="px-4 py-4">{role.isSuperAdmin ? <span className="text-sm font-medium">সব অনুমতি</span> : <span className="text-sm">{role._count?.platformRolePermissionsByRole ?? 0}টি নির্বাচিত</span>}</td><td className="px-5 py-4"><div className="flex justify-end gap-2"><Button variant="ghost" size="sm" onClick={() => openRole(role.id, true)}><Eye /> দেখুন</Button>{!role.isSuperAdmin ? <><Button variant="outline" size="sm" onClick={() => openRole(role.id)}><Pencil /> সম্পাদনা</Button><Button variant="ghost" size="sm" className="text-destructive hover:bg-destructive/10" onClick={() => confirmRoleDelete(role)}><Trash2 /> মুছুন</Button></> : null}</div></td></tr>)}</tbody></table></div> : !rolesQuery.isLoading && !rolesQuery.isError ? <p className="p-8 text-center text-sm text-muted-foreground">কোনো প্ল্যাটফর্ম রোল পাওয়া যায়নি।</p> : null}
          </CardContent></Card>
        </TabsContent>

      </Tabs>

      <Dialog open={newUserOpen} onOpenChange={(open) => { if (!open && !createUserMutation.isPending) setNewUserOpen(false); }}><DialogContent className="sm:max-w-xl"><DialogHeader><DialogTitle>প্ল্যাটফর্ম ব্যবহারকারী তৈরি করুন</DialogTitle><DialogDescription>একটি ভেরিফিকেশন ইমেইল পাঠানো হবে। ব্যবহারকারী ইমেইল ভেরিফাই করে পাসওয়ার্ড তৈরি না করা পর্যন্ত অ্যাকাউন্ট নিষ্ক্রিয় থাকবে।</DialogDescription></DialogHeader><form id="platform-user-create-form" className="space-y-4" onSubmit={submitNewUser}><FormField id="platform-user-name" label="পূর্ণ নাম" required><Input id="platform-user-name" autoComplete="name" value={newUserName} onChange={(event) => setNewUserName(event.target.value)} minLength={2} maxLength={120} required /></FormField><FormField id="platform-user-email" label="ইমেইল ঠিকানা" required><Input id="platform-user-email" type="email" autoComplete="email" value={newUserEmail} onChange={(event) => setNewUserEmail(event.target.value)} maxLength={254} required /></FormField><fieldset className="space-y-2"><legend className="text-sm font-medium">একটি রোল বেছে নিন <span className="text-destructive">*</span></legend>{(rolesQuery.data ?? []).map((role) => <label key={role.id} className="flex cursor-pointer items-center gap-3 rounded-lg border border-border px-3 py-2.5 text-sm hover:bg-muted/40"><input type="checkbox" checked={newUserRoleId === role.id} onChange={(event) => setNewUserRoleId(event.target.checked ? role.id : "")} className="size-4 accent-primary" /><span className="flex-1">{role.nameEn}{role.isSuperAdmin ? " · পূর্ণ অ্যাক্সেস" : ""}</span></label>)}</fieldset></form><DialogFooter><Button type="button" variant="outline" onClick={() => setNewUserOpen(false)} disabled={createUserMutation.isPending}>বাতিল</Button><Button form="platform-user-create-form" type="submit" disabled={createUserMutation.isPending || !newUserRoleId}>{createUserMutation.isPending ? "পাঠানো হচ্ছে…" : "ভেরিফিকেশন ইমেইল পাঠান"}<UserPlus /></Button></DialogFooter></DialogContent></Dialog>

      <Dialog open={userViewOpen} onOpenChange={(open) => { setUserViewOpen(open); if (!open) setSelectedUser(null); }}><DialogContent className="sm:max-w-lg"><DialogHeader><DialogTitle>{selectedUser?.name ?? "ব্যবহারকারীর বিবরণ"}</DialogTitle><DialogDescription>প্ল্যাটফর্ম অ্যাকাউন্টের তথ্য।</DialogDescription></DialogHeader>{selectedUser ? <dl className="grid gap-3 rounded-xl border bg-muted/20 p-4 text-sm"><div><dt className="text-xs text-muted-foreground">ইমেইল</dt><dd className="mt-1 font-medium">{selectedUser.email}</dd></div><div><dt className="text-xs text-muted-foreground">রোল</dt><dd className="mt-1 font-medium">{selectedUser.role.nameEn}</dd></div><div><dt className="text-xs text-muted-foreground">অবস্থা</dt><dd className="mt-1 font-medium">{selectedUser.isActive ? "সক্রিয়" : selectedUser.verificationPending ? "ভেরিফিকেশন বাকি" : "নিষ্ক্রিয়"}</dd></div><div><dt className="text-xs text-muted-foreground">সর্বশেষ লগইন</dt><dd className="mt-1 font-medium">{dateLabel(selectedUser.lastLoginAt)}</dd></div></dl> : null}<DialogFooter><Button type="button" variant="outline" onClick={() => { setUserViewOpen(false); setSelectedUser(null); }}>বন্ধ করুন</Button></DialogFooter></DialogContent></Dialog>

      <Dialog open={userEditOpen} onOpenChange={(open) => { if (!open && !editUserMutation.isPending) { setUserEditOpen(false); setSelectedUser(null); } }}><DialogContent className="sm:max-w-xl"><DialogHeader><DialogTitle>প্ল্যাটফর্ম ব্যবহারকারী সম্পাদনা</DialogTitle><DialogDescription>ব্যবহারকারীর নাম ও রোল হালনাগাদ করুন। রোল বদলালে বর্তমান সেশন লগআউট হবে।</DialogDescription></DialogHeader><form id="platform-user-edit-form" className="space-y-4" onSubmit={submitEditUser}><FormField id="platform-user-edit-name" label="পূর্ণ নাম" required><Input id="platform-user-edit-name" value={editUserName} onChange={(event) => setEditUserName(event.target.value)} minLength={2} maxLength={120} required /></FormField><p className="text-sm text-muted-foreground">{selectedUser?.email}</p><fieldset className="space-y-2"><legend className="text-sm font-medium">একটি রোল বেছে নিন <span className="text-destructive">*</span></legend>{selectedUser?.verificationPending ? <p className="text-xs text-muted-foreground">ইমেইল ভেরিফিকেশনের পর রোল পরিবর্তন করা যাবে।</p> : null}{(rolesQuery.data ?? []).map((role) => <label key={role.id} className={`flex items-center gap-3 rounded-lg border border-border px-3 py-2.5 text-sm ${selectedUser?.verificationPending ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:bg-muted/40"}`}><input type="checkbox" checked={editUserRoleId === role.id} disabled={selectedUser?.verificationPending} onChange={(event) => setEditUserRoleId(event.target.checked ? role.id : "")} className="size-4 accent-primary" /><span className="flex-1">{role.nameEn}{role.isSuperAdmin ? " · পূর্ণ অ্যাক্সেস" : ""}</span></label>)}</fieldset></form><DialogFooter><Button type="button" variant="outline" onClick={() => { setUserEditOpen(false); setSelectedUser(null); }} disabled={editUserMutation.isPending}>বাতিল</Button><Button form="platform-user-edit-form" type="submit" disabled={editUserMutation.isPending || !editUserName.trim() || !editUserRoleId}>{editUserMutation.isPending ? "সংরক্ষণ হচ্ছে…" : "পরিবর্তন সংরক্ষণ করুন"}<Pencil /></Button></DialogFooter></DialogContent></Dialog>

      <Dialog open={roleEditor !== null} onOpenChange={(open) => { if (!open && !roleMutation.isPending) setRoleEditor(null); }}><DialogContent className="flex h-[90vh] max-h-[94vh] w-[96vw] max-w-none flex-col gap-0 overflow-hidden p-0 sm:max-w-[1600px]"><DialogHeader className="shrink-0 border-b px-6 py-5"><DialogTitle className="text-xl">{roleEditor === "new" ? "প্ল্যাটফর্ম রোল তৈরি করুন" : roleReadOnly ? `${detailQuery.data?.nameEn ?? "প্ল্যাটফর্ম রোল"} দেখুন` : `${detailQuery.data?.nameEn ?? "প্ল্যাটফর্ম রোল"} সম্পাদনা`}</DialogTitle><DialogDescription>এই রোল প্ল্যাটফর্মের কোন কাজগুলো করতে পারবে তা নির্বাচন করুন। শুধু Super Admin-এর জন্য অনুমতি যাচাই প্রযোজ্য নয়।</DialogDescription></DialogHeader>
        {roleEditor !== "new" && detailQuery.isLoading ? <p className="flex-1 py-10 text-center text-sm text-muted-foreground">রোলের অনুমতি লোড হচ্ছে…</p> : roleEditor !== "new" && detailQuery.isError ? <p role="alert" className="flex-1 px-6 py-8 text-sm text-destructive">{errorLabel(detailQuery.error)}</p> : <form id="platform-role-form" className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5" onSubmit={submitRole}>
          <div className="grid gap-4 md:grid-cols-2"><FormField id="platform-role-name-en" label="রোলের নাম" required><Input id="platform-role-name-en" value={roleNameEn} onChange={(event) => setRoleNameEn(event.target.value)} disabled={roleReadOnly} required minLength={2} maxLength={100} placeholder="যেমন: অপারেশনস ম্যানেজার" /></FormField><FormField id="platform-role-description" label="বিবরণ (ঐচ্ছিক)"><Input id="platform-role-description" value={roleDescription} onChange={(event) => setRoleDescription(event.target.value)} disabled={roleReadOnly} maxLength={500} placeholder="এই রোলটি কীসের জন্য" /></FormField>{roleEditor === "new" ? <FormField id="platform-role-code" label="রোল কোড" required hint="ছোট হাতের ইংরেজি অক্ষর, সংখ্যা ও আন্ডারস্কোর।"><Input id="platform-role-code" value={roleCode} onChange={(event) => setRoleCode(event.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))} required pattern="[a-z][a-z0-9_]{1,59}" placeholder="operations_manager" /></FormField> : null}</div>
          {detailQuery.data?.isSuperAdmin ? <div className="rounded-xl border border-primary/20 bg-primary/5 p-5"><p className="font-semibold">সম্পূর্ণ সিস্টেম অ্যাক্সেস</p><p className="mt-1 text-sm text-muted-foreground">Super Admin-এর জন্য কোনো অনুমতি যাচাই প্রযোজ্য নয়। এটি সুরক্ষিত সিস্টেম রোল, সম্পাদনা করা যায় না।</p></div> : <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-muted/20 px-4 py-3"><div><h3 className="font-semibold">অনুমতি ম্যাট্রিক্স</h3><p className="text-sm text-muted-foreground">{permissionsQuery.data?.length ?? 0}টির মধ্যে {checkedPermissions.size}টি অনুমতি নির্বাচিত</p></div>{!roleReadOnly ? <label className="flex cursor-pointer items-center gap-3 text-sm font-medium">সব নির্বাচন<PermissionToggle checked={checkedPermissions.size > 0 && checkedPermissions.size === (permissionsQuery.data?.length ?? 0)} onChange={(checked) => setCheckedPermissions(checked ? new Set((permissionsQuery.data ?? []).map((permission) => permission.code)) : new Set())} label="সব অনুমতি নির্বাচন করুন" /></label> : null}</div>
            {permissionsQuery.isLoading ? <p className="py-6 text-sm text-muted-foreground">অনুমতির তালিকা লোড হচ্ছে…</p> : permissionsQuery.isError ? <p role="alert" className="text-sm text-destructive">{errorLabel(permissionsQuery.error)}</p> : <PlatformPermissionMatrix groups={permissionGroups} selected={checkedPermissions} readOnly={roleReadOnly} onChange={setCheckedPermissions} />}
          </>}
        </form>}
        <DialogFooter className="shrink-0 justify-between border-t bg-background px-6 py-4"><Button type="button" variant="outline" onClick={() => setRoleEditor(null)} disabled={roleMutation.isPending}><X /> {roleReadOnly ? "বন্ধ করুন" : "বাতিল"}</Button>{!roleReadOnly && !detailQuery.data?.isSuperAdmin ? <Button form="platform-role-form" type="submit" disabled={roleMutation.isPending || (roleEditor !== "new" && !detailQuery.data)}>{roleMutation.isPending ? "সংরক্ষণ হচ্ছে…" : roleEditor === "new" ? "রোল তৈরি করুন" : "পরিবর্তন সংরক্ষণ করুন"}<ShieldCheck /></Button> : null}</DialogFooter>
      </DialogContent></Dialog>

    </div>
  );
}

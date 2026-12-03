"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Swal from "sweetalert2";
import { Ban, Check, Eye, EyeOff, KeyRound, Pencil, Plus, Shield, ShieldCheck, Trash2, UsersRound } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { FormField, NativeSelect, textareaClass } from "@/components/common/form-field";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ApiError } from "@/lib/api/api-error";
import { useWorkspace } from "../use-workspace";
import { listProperties } from "@/features/properties/api/properties.api";
import { assignWorkspaceMember, createWorkspaceMember, createWorkspaceRole, deleteWorkspaceMember, deleteWorkspaceRole, listWorkspaceMembers, listWorkspacePermissions, listWorkspaceRoles, setWorkspaceMemberActive, updateWorkspaceRole, type WorkspaceMember, type WorkspacePermission, type WorkspaceRole } from "../api/access.api";

const ROOT_KEY = ["workspace", "access"] as const;
const ACTION_ORDER = ["VIEW", "CREATE", "EDIT", "DELETE", "ARCHIVE", "RESTORE", "RESET", "APPROVE", "VOID", "EXPORT", "IMPORT", "ASSIGN"];
const actionLabels: Record<string, string> = { VIEW: "View", CREATE: "Create", EDIT: "Edit", DELETE: "Delete", ARCHIVE: "Deactivate", RESTORE: "Restore", RESET: "Reset", APPROVE: "Approve", VOID: "Void", EXPORT: "Export", IMPORT: "Import", ASSIGN: "Assign" };
const titleCase = (value: string) => value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
const errorText = (error: unknown) => error instanceof ApiError ? error.message : "কাজটি সম্পন্ন করা যায়নি। আবার চেষ্টা করুন।";
const formatDate = (value: string | null) => value ? new Intl.DateTimeFormat("bn-BD", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)) : "এখনো লগইন করেননি";
const membershipOf = (member: WorkspaceMember) => member.membershipsByUser[0];
const permissionCodesOf = (role: WorkspaceRole) => role.rolePermissionsByRole.map((entry) => entry.permissionCode);

function Metric({ label, value, icon: Icon }: { label: string; value: number; icon: typeof UsersRound }) {
  return <Card className="gap-0"><CardContent className="flex items-center justify-between gap-3 p-4"><div><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p></div><span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary"><Icon aria-hidden="true" className="size-5" /></span></CardContent></Card>;
}

export function WorkspaceAccessSettings() {
  const queryClient = useQueryClient();
  const { user, tenant, membership, permissions, can } = useWorkspace();
  const [tab, setTab] = useState("roles");
  const [roleView, setRoleView] = useState<WorkspaceRole | null>(null);
  const [roleEditor, setRoleEditor] = useState<"new" | string | null>(null);
  const [memberEditor, setMemberEditor] = useState<WorkspaceMember | null>(null);
  const [memberView, setMemberView] = useState<WorkspaceMember | null>(null);
  const [memberCreateOpen, setMemberCreateOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [roleNameBn, setRoleNameBn] = useState("");
  const [roleNameEn, setRoleNameEn] = useState("");
  const [roleCode, setRoleCode] = useState("");
  const [roleDescription, setRoleDescription] = useState("");
  const [baseRoleId, setBaseRoleId] = useState("");
  const [checkedPermissions, setCheckedPermissions] = useState<Set<string>>(new Set());
  const [accessRoleId, setAccessRoleId] = useState("");
  const [editMemberName, setEditMemberName] = useState("");
  const [scopeAll, setScopeAll] = useState(true);
  const [selectedPropertyIds, setSelectedPropertyIds] = useState<Set<string>>(new Set());
  const [newMemberName, setNewMemberName] = useState("");
  const [newMemberEmail, setNewMemberEmail] = useState("");
  const [newMemberPhone, setNewMemberPhone] = useState("");
  const [newMemberPassword, setNewMemberPassword] = useState("");
  const [showNewMemberPassword, setShowNewMemberPassword] = useState(false);
  const [newMemberRoleId, setNewMemberRoleId] = useState("");
  const [newMemberScopeAll, setNewMemberScopeAll] = useState(true);
  const [newMemberPropertyIds, setNewMemberPropertyIds] = useState<Set<string>>(new Set());

  const canViewRoles = can("role.view");
  const canViewMembers = can("staff_user.view");
  const rolesQuery = useQuery({ queryKey: [...ROOT_KEY, "roles"], queryFn: listWorkspaceRoles, enabled: canViewRoles });
  const permissionsQuery = useQuery({ queryKey: [...ROOT_KEY, "permissions"], queryFn: listWorkspacePermissions, enabled: canViewRoles });
  const membersQuery = useQuery({ queryKey: [...ROOT_KEY, "members", search], queryFn: () => listWorkspaceMembers(search), enabled: canViewMembers });
  const propertiesQuery = useQuery({ queryKey: ["properties", "assignable-options"], queryFn: () => listProperties({ pageSize: 100, sort: "name", order: "asc", status: "active" }), enabled: (Boolean(memberEditor) || memberCreateOpen) && can("property.view") });
  const roles = rolesQuery.data?.data ?? [];
  const customRoles = roles.filter((role) => !role.isSystem);
  const permissionsByModule = useMemo(() => {
    const grouped = new Map<string, WorkspacePermission[]>();
    for (const permission of permissionsQuery.data?.data ?? []) grouped.set(permission.module, [...(grouped.get(permission.module) ?? []), permission]);
    return [...grouped.entries()];
  }, [permissionsQuery.data]);
  const properties = propertiesQuery.data?.data.filter((property) => !property.isArchived) ?? [];

  useEffect(() => {
    if (roleEditor === "new") {
      setRoleNameBn(""); setRoleNameEn(""); setRoleCode(""); setRoleDescription(""); setBaseRoleId(""); setCheckedPermissions(new Set());
      return;
    }
    if (typeof roleEditor === "string") {
      const role = roles.find((item) => item.id === roleEditor);
      if (role) { setRoleNameBn(role.nameBn); setRoleNameEn(role.nameEn); setRoleCode(role.code); setRoleDescription(role.description ?? ""); setBaseRoleId(""); setCheckedPermissions(new Set(permissionCodesOf(role))); }
    }
  }, [roleEditor, roles]);

  const invalidateAccess = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: [...ROOT_KEY, "roles"] }),
      queryClient.invalidateQueries({ queryKey: [...ROOT_KEY, "members"] }),
      queryClient.invalidateQueries({ queryKey: ["auth", "profile"] }),
    ]);
  };

  const roleSaveMutation = useMutation({
    mutationFn: async () => {
      const input = { code: roleCode.trim().toUpperCase(), nameBn: roleNameBn.trim(), nameEn: roleNameEn.trim(), ...(roleDescription.trim() ? { description: roleDescription.trim() } : {}), ...(baseRoleId ? { baseRoleId } : {}), permissionCodes: [...checkedPermissions] };
      return roleEditor === "new" ? createWorkspaceRole(input) : updateWorkspaceRole(roleEditor!, { nameBn: input.nameBn, nameEn: input.nameEn, description: input.description ?? null, permissionCodes: input.permissionCodes });
    },
    onSuccess: async () => { toast.success(roleEditor === "new" ? "নতুন role তৈরি হয়েছে" : "Role আপডেট হয়েছে"); setRoleEditor(null); await invalidateAccess(); },
    onError: (error) => toast.error("Role সংরক্ষণ করা যায়নি", { description: errorText(error) }),
  });
  const roleDeleteMutation = useMutation({ mutationFn: deleteWorkspaceRole, onSuccess: async () => { toast.success("Custom role মুছে ফেলা হয়েছে"); await invalidateAccess(); }, onError: (error) => toast.error("Role মুছতে পারিনি", { description: errorText(error) }) });
  const memberAccessMutation = useMutation({ mutationFn: ({ id, input }: { id: string; input: { name: string; roleId: string; scopeAll: boolean; propertyIds: string[] } }) => assignWorkspaceMember(id, input), onSuccess: async () => { toast.success("সদস্যের access আপডেট হয়েছে"); setMemberEditor(null); await invalidateAccess(); }, onError: (error) => toast.error("সদস্যের access বদলানো যায়নি", { description: errorText(error) }) });
  const memberStatusMutation = useMutation({ mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) => setWorkspaceMemberActive(id, isActive), onSuccess: async (_result, variables) => { toast.success(variables.isActive ? "সদস্য সক্রিয় হয়েছে" : "সদস্য নিষ্ক্রিয় হয়েছে"); await invalidateAccess(); }, onError: (error) => toast.error("সদস্যের status বদলানো যায়নি", { description: errorText(error) }) });
  const memberCreateMutation = useMutation({
    mutationFn: createWorkspaceMember,
    onSuccess: async () => { toast.success("সদস্যের account তৈরি হয়েছে এবং সক্রিয় আছে"); setMemberCreateOpen(false); await invalidateAccess(); },
    onError: (error) => toast.error("সদস্য তৈরি করা যায়নি", { description: errorText(error) }),
  });
  const memberDeleteMutation = useMutation({ mutationFn: deleteWorkspaceMember, onSuccess: async () => { toast.success("সদস্য মুছে ফেলা হয়েছে"); await invalidateAccess(); }, onError: (error) => toast.error("সদস্য মুছতে পারিনি", { description: errorText(error) }) });

  function togglePermission(code: string, checked: boolean) {
    setCheckedPermissions((current) => { const next = new Set(current); if (checked) next.add(code); else next.delete(code); return next; });
  }

  function applyRoleBase(roleId: string) {
    setBaseRoleId(roleId);
    const role = roles.find((item) => item.id === roleId);
    setCheckedPermissions(new Set(role ? permissionCodesOf(role) : []));
  }

  function openMemberEditor(member: WorkspaceMember) {
    const access = membershipOf(member);
    setEditMemberName(member.name);
    setAccessRoleId(access?.role.id ?? roles.find((role) => !role.isSystem)?.id ?? roles[0]?.id ?? "");
    setScopeAll(access?.scopeAll ?? true);
    setSelectedPropertyIds(new Set(access?.membershipPropertyScopesByMembership.map((scope) => scope.propertyId) ?? []));
    setMemberEditor(member);
  }

  function openCreateMember() {
    setNewMemberName(""); setNewMemberEmail(""); setNewMemberPhone(""); setNewMemberPassword(""); setShowNewMemberPassword(false);
    setNewMemberRoleId(roles.find((role) => !role.isSystem)?.id ?? roles.find((role) => role.code !== "OWNER" && role.code !== "RENTER")?.id ?? "");
    setNewMemberScopeAll(true); setNewMemberPropertyIds(new Set()); setMemberCreateOpen(true);
  }

  function submitRole(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!roleNameBn.trim() || !roleNameEn.trim() || checkedPermissions.size === 0 || (roleEditor === "new" && !/^[A-Z][A-Z0-9_]{2,50}$/.test(roleCode.trim().toUpperCase()))) return;
    roleSaveMutation.mutate();
  }

  function submitMemberAccess(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!memberEditor || !editMemberName.trim() || !accessRoleId || (!scopeAll && selectedPropertyIds.size === 0)) return;
    memberAccessMutation.mutate({ id: memberEditor.id, input: { name: editMemberName.trim(), roleId: accessRoleId, scopeAll, propertyIds: scopeAll ? [] : [...selectedPropertyIds] } });
  }

  function submitCreateMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!newMemberRoleId || !newMemberName.trim() || (!newMemberEmail.trim() && !newMemberPhone.trim()) || newMemberPassword.length < 12 || (!newMemberScopeAll && newMemberPropertyIds.size === 0)) return;
    memberCreateMutation.mutate({ name: newMemberName.trim(), ...(newMemberEmail.trim() ? { email: newMemberEmail.trim().toLowerCase() } : {}), ...(newMemberPhone.trim() ? { phone: newMemberPhone.trim() } : {}), password: newMemberPassword, roleId: newMemberRoleId, scopeAll: newMemberScopeAll, propertyIds: newMemberScopeAll ? [] : [...newMemberPropertyIds] });
  }

  async function confirmDeleteMember(member: WorkspaceMember) {
    const result = await Swal.fire({
      title: "সদস্যের account মুছবেন?",
      text: `${member.name}-এর account ও workspace access মুছে যাবে।`,
      showCancelButton: true,
      confirmButtonText: "Account মুছুন",
      cancelButtonText: "বাতিল",
      confirmButtonColor: "#114f4d",
      reverseButtons: true,
      focusCancel: true,
    });
    if (result.isConfirmed) memberDeleteMutation.mutate(member.id);
  }

  async function confirmDeleteRole(role: WorkspaceRole) {
    const result = await Swal.fire({
      title: "Custom role মুছবেন?",
      text: `${role.nameBn} কোনো member বা অন্য role ব্যবহার করলে মুছতে পারবেন না।`,
      showCancelButton: true,
      confirmButtonText: "Role মুছুন",
      cancelButtonText: "বাতিল",
      confirmButtonColor: "#114f4d",
      reverseButtons: true,
      focusCancel: true,
    });
    if (result.isConfirmed) roleDeleteMutation.mutate(role.id);
  }

  return (
    <div className="space-y-6">
      <section className="flex flex-col justify-between gap-4 rounded-2xl bg-primary p-6 text-primary-foreground sm:flex-row sm:items-center sm:p-8">
        <div><p className="text-xs font-semibold tracking-[0.14em] text-primary-foreground/70">WORKSPACE ACCESS</p><h1 className="mt-2 font-brand text-3xl">Settings</h1><p className="mt-2 max-w-2xl text-sm text-primary-foreground/80">আপনার workspace-এর team, role এবং permission পরিচালনা করুন।</p></div>
        {tab === "team" && can("staff_user.create") ? <Button className="bg-background text-foreground hover:bg-background/90" onClick={openCreateMember} disabled={!roles.length}><Plus /> নতুন সদস্য</Button> : null}
        {tab === "roles" && can("role.create") ? <Button className="bg-background text-foreground hover:bg-background/90" onClick={() => setRoleEditor("new")}><Plus /> নতুন role</Button> : null}
      </section>

      <Tabs value={tab} onValueChange={(value) => setTab(String(value))}>
        <TabsList className="grid h-auto w-full grid-cols-3 rounded-xl bg-muted p-1 sm:w-[34rem]">
          <TabsTrigger value="workspace" className="h-9">Workspace</TabsTrigger><TabsTrigger value="team" className="h-9">Team members</TabsTrigger><TabsTrigger value="roles" className="h-9">Roles &amp; permissions</TabsTrigger>
        </TabsList>

        <TabsContent value="workspace" className="mt-4"><Card><CardHeader><CardTitle>Workspace profile</CardTitle><CardDescription>আপনার workspace-এর পরিচিতি ও বর্তমান access scope।</CardDescription></CardHeader><CardContent className="grid gap-4 sm:grid-cols-2"><div className="rounded-xl bg-muted/50 p-4"><p className="text-xs text-muted-foreground">Workspace</p><p className="mt-1 font-semibold">{tenant?.name ?? "—"}</p><p className="mt-1 text-xs text-muted-foreground">{tenant?.slug ?? ""}.bashadesk.com</p></div><div className="rounded-xl bg-muted/50 p-4"><p className="text-xs text-muted-foreground">আপনার access</p><p className="mt-1 font-semibold">{membership?.role.nameBn ?? "—"}</p><p className="mt-1 text-xs text-muted-foreground">{membership?.scopeAll ? "সব property" : `${membership?.propertyIds.length ?? 0}টি property`}</p></div><div className="rounded-xl bg-muted/50 p-4 sm:col-span-2"><p className="text-xs text-muted-foreground">সাইন ইন করা account</p><p className="mt-1 font-medium">{user?.name}</p><p className="text-sm text-muted-foreground">{user?.email ?? user?.phone}</p></div></CardContent></Card></TabsContent>

        <TabsContent value="roles" className="mt-4 space-y-4">
          {!canViewRoles ? <Card><CardContent className="p-8 text-center"><Shield className="mx-auto size-8 text-muted-foreground" /><h2 className="mt-3 font-semibold">Role দেখার অনুমতি নেই</h2><p className="mt-1 text-sm text-muted-foreground">Workspace Owner-কে `role.view` permission দিতে বলুন।</p></CardContent></Card> : null}
          {canViewRoles ? <Card className="overflow-hidden"><CardHeader className="flex flex-col gap-3 border-b sm:flex-row sm:items-end sm:justify-between"><div><CardTitle>Roles &amp; permissions</CardTitle><CardDescription className="mt-1">Workspace Owner-এর access system role হিসেবে সুরক্ষিত। অন্য role-এর permission নির্দিষ্ট করে দিন।</CardDescription></div>{can("role.create") ? <Button className="cursor-pointer" onClick={() => setRoleEditor("new")}><Plus /> New role</Button> : null}</CardHeader><CardContent className="p-0">
            {rolesQuery.isLoading ? <p className="p-6 text-sm text-muted-foreground">Role তালিকা আসছে…</p> : null}
            {rolesQuery.isError ? <p role="alert" className="p-6 text-sm text-destructive">{errorText(rolesQuery.error)}</p> : null}
            {roles.length ? <div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-sm"><thead className="bg-muted/50 text-xs uppercase tracking-wide text-muted-foreground"><tr><th className="px-5 py-3 font-semibold">Role</th><th className="px-4 py-3 font-semibold">Description</th><th className="px-4 py-3 text-center font-semibold">Users</th><th className="px-4 py-3 font-semibold">Permissions</th><th className="px-5 py-3 text-right font-semibold">Actions</th></tr></thead><tbody>{roles.map((role) => <tr key={role.id} className="border-t border-border/70 hover:bg-muted/20"><td className="px-5 py-4"><div className="flex items-center gap-2"><span className="grid size-9 place-items-center rounded-lg bg-primary/5 text-primary"><ShieldCheck className="size-4" /></span><div><p className="font-semibold">{role.nameEn}</p><p className="text-xs text-muted-foreground">{role.code}</p></div><span className="rounded-full bg-primary/5 px-2 py-0.5 text-[10px] font-medium text-primary">{role.isSystem ? "System" : "Custom"}</span></div></td><td className="max-w-[28rem] px-4 py-4 text-muted-foreground">{role.code === "OWNER" ? "Full workspace access." : role.description || "—"}</td><td className="px-4 py-4 text-center tabular-nums">{role._count.membershipsByRole}</td><td className="px-4 py-4">{role.code === "OWNER" ? <span className="text-sm font-medium">All permissions</span> : <span className="text-sm">{role.rolePermissionsByRole.length} selected</span>}</td><td className="px-5 py-4"><div className="flex justify-end gap-2"><Button className="cursor-pointer" variant="ghost" size="sm" onClick={() => setRoleView(role)}><Eye /> View</Button>{!role.isSystem && can("role.edit") ? <Button className="cursor-pointer" variant="outline" size="sm" onClick={() => setRoleEditor(role.id)}><Pencil /> Edit</Button> : null}{!role.isSystem && can("role.delete") ? <Button className="cursor-pointer text-primary" variant="ghost" size="sm" onClick={() => void confirmDeleteRole(role)}><Trash2 /> Delete</Button> : null}</div></td></tr>)}</tbody></table></div> : !rolesQuery.isLoading && !rolesQuery.isError ? <p className="p-8 text-center text-sm text-muted-foreground">কোনো role পাওয়া যায়নি।</p> : null}
          </CardContent></Card> : null}
        </TabsContent>

        <TabsContent value="team" className="mt-4 space-y-4">
          {!canViewMembers ? <Card><CardContent className="p-8 text-center"><UsersRound className="mx-auto size-8 text-muted-foreground" /><h2 className="mt-3 font-semibold">Team দেখার অনুমতি নেই</h2><p className="mt-1 text-sm text-muted-foreground">Workspace Owner-কে `staff_user.view` permission দিতে বলুন।</p></CardContent></Card> : <>
            <section className="grid gap-3 sm:grid-cols-3"><Metric label="সক্রিয় সদস্য" value={membersQuery.data?.data.filter((member) => member.isActive && membershipOf(member)?.isActive).length ?? 0} icon={UsersRound} /><Metric label="সদস্য সংখ্যা" value={membersQuery.data?.meta.total ?? 0} icon={UsersRound} /><Metric label="Custom role" value={customRoles.length} icon={KeyRound} /></section>
            <Card><CardHeader className="flex flex-col gap-3 border-b sm:flex-row sm:items-end sm:justify-between"><div><CardTitle>Team members</CardTitle><CardDescription className="mt-1">সদস্যদের account, role এবং property access পরিচালনা করুন।</CardDescription></div><div className="flex flex-col gap-2 sm:flex-row"><Input className="sm:w-64" placeholder="নাম, email বা phone খুঁজুন" aria-label="সদস্য খুঁজুন" value={search} onChange={(event) => setSearch(event.target.value)} />{can("staff_user.create") ? <Button onClick={openCreateMember} disabled={!roles.length}><Plus /> নতুন সদস্য</Button> : null}</div></CardHeader><CardContent className="p-0">
              {membersQuery.isLoading ? <p className="p-6 text-sm text-muted-foreground">সদস্য তালিকা আসছে…</p> : null}{membersQuery.isError ? <p role="alert" className="p-6 text-sm text-destructive">{errorText(membersQuery.error)}</p> : null}{membersQuery.data?.data.length === 0 ? <p className="p-8 text-center text-sm text-muted-foreground">কোনো সদস্য পাওয়া যায়নি।</p> : null}
              {membersQuery.data?.data.length ? <div className="overflow-x-auto"><table className="w-full min-w-[72rem] text-left text-sm"><thead className="bg-muted/50 text-xs text-muted-foreground"><tr><th className="px-5 py-3 font-medium">সদস্য</th><th className="px-4 py-3 font-medium">Role</th><th className="px-4 py-3 font-medium">Property scope</th><th className="px-4 py-3 font-medium">শেষ লগইন</th><th className="px-4 py-3 font-medium">Status</th><th className="px-5 py-3 text-right font-medium">Actions</th></tr></thead><tbody>{membersQuery.data.data.map((member) => { const access = membershipOf(member); const isOwner = access?.role.code === "OWNER"; const active = Boolean(member.isActive && access?.isActive); return <tr key={member.id} className="border-t border-border/70 hover:bg-muted/30"><td className="px-5 py-3"><p className="font-medium">{member.name}</p><p className="text-xs text-muted-foreground">{member.email ?? member.phone ?? "Contact নেই"}</p></td><td className="px-4 py-3"><span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">{access?.role.nameBn ?? "Role নেই"}</span></td><td className="px-4 py-3 text-xs text-muted-foreground">{!access ? "—" : access.scopeAll ? "সব property" : `${access.membershipPropertyScopesByMembership.length}টি নির্দিষ্ট property`}</td><td className="px-4 py-3 text-xs text-muted-foreground">{formatDate(member.lastLoginAt)}</td><td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-xs ${active ? "bg-primary/10 text-primary" : "bg-primary/5 text-foreground/60"}`}>{active ? "সক্রিয়" : "নিষ্ক্রিয়"}</span></td><td className="px-5 py-3"><div className="flex justify-end gap-1.5">{can("staff_user.view") ? <Button className="cursor-pointer" size="sm" variant="ghost" onClick={() => setMemberView(member)}><Eye /> View</Button> : null}{!isOwner && can("staff_user.archive") ? <Button className="cursor-pointer" size="sm" variant="ghost" disabled={memberStatusMutation.isPending} onClick={() => memberStatusMutation.mutate({ id: member.id, isActive: !active })}><Ban /> {active ? "Deactivate" : "Activate"}</Button> : null}{!isOwner && can("staff_user.assign") ? <Button className="cursor-pointer" size="sm" variant="outline" onClick={() => openMemberEditor(member)}><Pencil /> Edit</Button> : null}{!isOwner && can("staff_user.delete") ? <Button className="cursor-pointer" size="sm" variant="ghost" onClick={() => void confirmDeleteMember(member)}><Trash2 className="text-primary" /> <span className="text-primary">Delete</span></Button> : null}</div></td></tr>; })}</tbody></table></div> : null}
            </CardContent></Card>
          </>}
        </TabsContent>
      </Tabs>

      <Dialog open={Boolean(roleView)} onOpenChange={(open) => { if (!open) setRoleView(null); }}><DialogContent className="flex h-[90vh] max-h-[94vh] w-[96vw] max-w-none flex-col gap-0 overflow-hidden p-0 sm:max-w-[1500px]"><DialogHeader className="shrink-0 border-b px-6 py-5"><DialogTitle className="text-xl">View {roleView?.nameEn}</DialogTitle><DialogDescription>{roleView?.description || (roleView?.code === "OWNER" ? "Full workspace access. Workspace Owner is protected." : "এই role-এর permission ও workspace access দেখুন।")}</DialogDescription></DialogHeader><div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-6">{roleView?.code === "OWNER" ? <div className="rounded-xl border border-primary/20 bg-primary/5 p-5"><p className="font-semibold">Full workspace access</p><p className="mt-1 text-sm text-muted-foreground">Workspace Owner system role-এর সব permission আছে এবং এটি edit বা delete করা যাবে না।</p></div> : <><div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-primary/5 px-4 py-3"><div><h3 className="font-semibold">Permission matrix</h3><p className="text-sm text-muted-foreground">{roleView?.rolePermissionsByRole.length ?? 0} of {permissionsQuery.data?.data.length ?? 0} permissions selected</p></div></div>{permissionsQuery.isLoading ? <p className="py-6 text-sm text-muted-foreground">Permission catalog আসছে…</p> : permissionsQuery.isError ? <p role="alert" className="text-sm text-destructive">{errorText(permissionsQuery.error)}</p> : roleView ? <PermissionMatrix groups={permissionsByModule} selected={new Set(permissionCodesOf(roleView))} /> : null}</>}</div><DialogFooter className="shrink-0 justify-end border-t bg-background px-6 py-4"><Button className="cursor-pointer" type="button" variant="outline" onClick={() => setRoleView(null)}>Close</Button></DialogFooter></DialogContent></Dialog>

      <Dialog open={roleEditor !== null} onOpenChange={(open) => { if (!open && !roleSaveMutation.isPending) setRoleEditor(null); }}><DialogContent className="max-h-[92vh] overflow-hidden sm:max-w-5xl"><DialogHeader><DialogTitle>{roleEditor === "new" ? "Custom role তৈরি করুন" : `${roleNameBn || roleNameEn} সম্পাদনা`}</DialogTitle><DialogDescription>Role-এর নাম দিন এবং প্রতিটি module-এ কী করা যাবে বেছে নিন। নিজের permission-এর বাইরে access দেওয়া যাবে না।</DialogDescription></DialogHeader><form id="workspace-role-form" className="min-h-0 space-y-5 overflow-y-auto pr-1" onSubmit={submitRole}>
        <div className="grid gap-4 sm:grid-cols-2"><FormField id="workspace-role-name-en" label="Role name" required><Input id="workspace-role-name-en" value={roleNameEn} onChange={(event) => setRoleNameEn(event.target.value)} minLength={2} maxLength={120} required placeholder="Property Supervisor" /></FormField><FormField id="workspace-role-name-bn" label="বাংলা নাম" required><Input id="workspace-role-name-bn" value={roleNameBn} onChange={(event) => setRoleNameBn(event.target.value)} minLength={2} maxLength={120} required placeholder="প্রপার্টি সুপারভাইজার" /></FormField>{roleEditor === "new" ? <FormField id="workspace-role-code" label="Role code" required hint="ইংরেজি বড় হাতের অক্ষর, সংখ্যা ও underscore।"><Input id="workspace-role-code" value={roleCode} onChange={(event) => setRoleCode(event.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, ""))} pattern="[A-Z][A-Z0-9_]{2,50}" required placeholder="PROPERTY_SUPERVISOR" /></FormField> : null}{roleEditor === "new" ? <FormField id="workspace-role-base" label="শুরু করার জন্য system role (ঐচ্ছিক)"><NativeSelect id="workspace-role-base" value={baseRoleId} onChange={(event) => applyRoleBase(event.target.value)}><option value="">ফাঁকা permission দিয়ে শুরু</option>{roles.filter((role) => role.isSystem).map((role) => <option key={role.id} value={role.id}>{role.nameBn} · {role.nameEn}</option>)}</NativeSelect></FormField> : null}<FormField id="workspace-role-description" label="বর্ণনা" className="sm:col-span-2"><textarea id="workspace-role-description" className={textareaClass} rows={2} maxLength={500} value={roleDescription} onChange={(event) => setRoleDescription(event.target.value)} placeholder="এই role কার জন্য এবং কী কাজ করবে" /></FormField></div>
        <div className="flex flex-wrap items-end justify-between gap-3"><div><h3 className="text-sm font-semibold">Permission matrix</h3><p className="mt-0.5 text-xs text-muted-foreground">{checkedPermissions.size}টি permission বাছাই করা হয়েছে</p></div><Button type="button" size="sm" variant="outline" onClick={() => { const grantable = (permissionsQuery.data?.data ?? []).filter((permission) => can(permission.code)).map((permission) => permission.code); setCheckedPermissions(new Set(checkedPermissions.size === grantable.length ? [] : grantable)); }}>আমার সব permission বাছুন</Button></div>
        {permissionsQuery.isLoading ? <p className="py-5 text-sm text-muted-foreground">Permission catalog আসছে…</p> : permissionsQuery.isError ? <p role="alert" className="text-sm text-destructive">{errorText(permissionsQuery.error)}</p> : <div className="space-y-3">{permissionsByModule.map(([module, modulePermissions]) => { const grantable = modulePermissions.filter((permission) => can(permission.code)); return <section key={module} className="overflow-hidden rounded-xl border border-border"><header className="flex items-center justify-between gap-3 bg-muted/60 px-4 py-2.5"><h4 className="text-sm font-semibold">{titleCase(module)}</h4><span className="text-xs text-muted-foreground">{modulePermissions.filter((permission) => checkedPermissions.has(permission.code)).length}/{modulePermissions.length}</span></header><div className="grid gap-x-3 sm:grid-cols-2 lg:grid-cols-3">{modulePermissions.sort((a, b) => ACTION_ORDER.indexOf(a.action) - ACTION_ORDER.indexOf(b.action)).map((permission) => { const checked = checkedPermissions.has(permission.code); const mayGrant = can(permission.code); return <label key={permission.code} className={`flex items-start gap-2.5 border-b border-border/60 px-4 py-3 text-sm ${checked || mayGrant ? "cursor-pointer hover:bg-muted/30" : "cursor-not-allowed opacity-55"}`}><input type="checkbox" className="mt-0.5 size-4 accent-primary" checked={checked} disabled={!mayGrant && !checked} onChange={(event) => togglePermission(permission.code, event.target.checked)} /><span><span className="block font-medium">{actionLabels[permission.action] ?? titleCase(permission.action)}</span><span className="block text-xs text-muted-foreground">{permission.descriptionBn || permission.descriptionEn || permission.code}{!mayGrant ? " · আপনার access নেই" : ""}</span></span></label>; })}</div>{grantable.length === 0 ? <p className="px-4 pb-3 text-xs text-muted-foreground">এই module-এর permission আপনি দিতে পারবেন না।</p> : null}</section>; })}</div>}
      </form><DialogFooter><Button type="button" variant="outline" disabled={roleSaveMutation.isPending} onClick={() => setRoleEditor(null)}>বাতিল</Button><Button type="submit" form="workspace-role-form" disabled={roleSaveMutation.isPending || !roleNameBn.trim() || !roleNameEn.trim() || checkedPermissions.size === 0 || (roleEditor === "new" && !roleCode.trim())}>{roleSaveMutation.isPending ? "সংরক্ষণ হচ্ছে…" : roleEditor === "new" ? "Role তৈরি করুন" : "পরিবর্তন সংরক্ষণ"}<Check /></Button></DialogFooter></DialogContent></Dialog>

      <Dialog open={Boolean(memberEditor)} onOpenChange={(open) => { if (!open && !memberAccessMutation.isPending) setMemberEditor(null); }}><DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl"><DialogHeader><DialogTitle>সদস্য সম্পাদনা</DialogTitle><DialogDescription>{memberEditor?.name} · একটি role এবং property scope বেছে নিন।</DialogDescription></DialogHeader><form id="workspace-member-access" className="space-y-4" onSubmit={submitMemberAccess}><FormField id="edit-member-name" label="পূর্ণ নাম" required><Input id="edit-member-name" value={editMemberName} onChange={(event) => setEditMemberName(event.target.value)} minLength={2} maxLength={120} required /></FormField><fieldset className="space-y-2"><legend className="mb-2 text-sm font-medium">Workspace role <span className="text-destructive">*</span></legend>{roles.filter((role) => role.code !== "OWNER" && role.code !== "RENTER").map((role) => <label key={role.id} className={`flex cursor-pointer items-center gap-3 rounded-lg border border-border px-3 py-2.5 text-sm hover:bg-muted/40 ${accessRoleId === role.id ? "border-primary bg-primary/5" : ""}`}><input type="checkbox" className="size-4 accent-primary" checked={accessRoleId === role.id} onChange={(event) => setAccessRoleId(event.target.checked ? role.id : "")} /><span>{role.nameBn} · {role.nameEn}</span></label>)}</fieldset><ScopePicker scopeAll={scopeAll} setScopeAll={setScopeAll} selected={selectedPropertyIds} setSelected={setSelectedPropertyIds} canViewProperties={can("property.view")} loading={propertiesQuery.isLoading} error={propertiesQuery.isError ? errorText(propertiesQuery.error) : null} properties={properties} idPrefix="member" /></form><DialogFooter><Button className="cursor-pointer" type="button" variant="outline" onClick={() => setMemberEditor(null)} disabled={memberAccessMutation.isPending}>বাতিল</Button><Button className="cursor-pointer" type="submit" form="workspace-member-access" disabled={memberAccessMutation.isPending || !editMemberName.trim() || !accessRoleId || (!scopeAll && selectedPropertyIds.size === 0)}>{memberAccessMutation.isPending ? "সংরক্ষণ হচ্ছে…" : "পরিবর্তন সংরক্ষণ"}<Check /></Button></DialogFooter></DialogContent></Dialog>

      <Dialog open={memberCreateOpen} onOpenChange={(open) => { if (!open && !memberCreateMutation.isPending) setMemberCreateOpen(false); }}><DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl"><DialogHeader><DialogTitle>নতুন team member</DialogTitle><DialogDescription>Account তৈরি হলেই সক্রিয় হবে। Email verification লাগবে না।</DialogDescription></DialogHeader><form id="workspace-member-create" className="space-y-4" onSubmit={submitCreateMember}><div className="grid gap-4 sm:grid-cols-2"><FormField id="new-member-name" label="পূর্ণ নাম" required><Input id="new-member-name" value={newMemberName} onChange={(event) => setNewMemberName(event.target.value)} minLength={2} maxLength={120} required /></FormField><FormField id="new-member-email" label="Email"><Input id="new-member-email" type="email" autoComplete="email" value={newMemberEmail} onChange={(event) => setNewMemberEmail(event.target.value)} placeholder="name@example.com" /></FormField><FormField id="new-member-phone" label="Phone"><Input id="new-member-phone" type="tel" autoComplete="tel" value={newMemberPhone} onChange={(event) => setNewMemberPhone(event.target.value)} placeholder="+8801XXXXXXXXX" /></FormField><FormField id="new-member-password" label="Password (কমপক্ষে ১২ অক্ষর)" required><div className="relative"><Input id="new-member-password" type={showNewMemberPassword ? "text" : "password"} autoComplete="new-password" value={newMemberPassword} onChange={(event) => setNewMemberPassword(event.target.value)} minLength={12} maxLength={72} required className="pr-11" /><button type="button" aria-label={showNewMemberPassword ? "Password লুকান" : "Password দেখান"} className="absolute inset-y-0 right-0 grid w-10 cursor-pointer place-items-center text-muted-foreground" onClick={() => setShowNewMemberPassword((value) => !value)}>{showNewMemberPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}</button></div></FormField></div><p className="text-xs text-muted-foreground">Email অথবা phone—কমপক্ষে একটি দিতে হবে। Password member-কে নিরাপদভাবে দিন।</p><fieldset className="space-y-2"><legend className="mb-2 text-sm font-medium">Workspace role <span className="text-destructive">*</span></legend>{roles.filter((role) => role.code !== "OWNER" && role.code !== "RENTER").map((role) => <label key={role.id} className={`flex cursor-pointer items-center gap-3 rounded-lg border border-border px-3 py-2.5 text-sm hover:bg-muted/40 ${newMemberRoleId === role.id ? "border-primary bg-primary/5" : ""}`}><input type="checkbox" className="size-4 accent-primary" checked={newMemberRoleId === role.id} onChange={(event) => setNewMemberRoleId(event.target.checked ? role.id : "")} /><span>{role.nameBn} · {role.nameEn}</span></label>)}</fieldset><ScopePicker scopeAll={newMemberScopeAll} setScopeAll={setNewMemberScopeAll} selected={newMemberPropertyIds} setSelected={setNewMemberPropertyIds} canViewProperties={can("property.view")} loading={propertiesQuery.isLoading} error={propertiesQuery.isError ? errorText(propertiesQuery.error) : null} properties={properties} idPrefix="new-member" /></form><DialogFooter><Button className="cursor-pointer" type="button" variant="outline" disabled={memberCreateMutation.isPending} onClick={() => setMemberCreateOpen(false)}>বাতিল</Button><Button className="cursor-pointer" type="submit" form="workspace-member-create" disabled={memberCreateMutation.isPending || !newMemberName.trim() || (!newMemberEmail.trim() && !newMemberPhone.trim()) || newMemberPassword.length < 12 || !newMemberRoleId || (!newMemberScopeAll && newMemberPropertyIds.size === 0)}>{memberCreateMutation.isPending ? "তৈরি হচ্ছে…" : "Account তৈরি করুন"}<Plus /></Button></DialogFooter></DialogContent></Dialog>

      <Dialog open={Boolean(memberView)} onOpenChange={(open) => { if (!open) setMemberView(null); }}><DialogContent className="sm:max-w-xl"><DialogHeader><DialogTitle>View {memberView?.name}</DialogTitle><DialogDescription>Team member account ও access-এর তথ্য।</DialogDescription></DialogHeader>{memberView ? <dl className="grid gap-3 rounded-xl border border-border p-4 text-sm sm:grid-cols-2"><div><dt className="text-muted-foreground">Name</dt><dd className="mt-1 font-medium">{memberView.name}</dd></div><div><dt className="text-muted-foreground">Email</dt><dd className="mt-1 font-medium">{memberView.email ?? "—"}</dd></div><div><dt className="text-muted-foreground">Phone</dt><dd className="mt-1 font-medium">{memberView.phone ?? "—"}</dd></div><div><dt className="text-muted-foreground">Role</dt><dd className="mt-1 font-medium">{membershipOf(memberView)?.role.nameBn ?? "—"}</dd></div><div><dt className="text-muted-foreground">Property scope</dt><dd className="mt-1 font-medium">{membershipOf(memberView)?.scopeAll ? "সব property" : `${membershipOf(memberView)?.membershipPropertyScopesByMembership.length ?? 0}টি নির্দিষ্ট property`}</dd></div><div><dt className="text-muted-foreground">Status</dt><dd className="mt-1 font-medium">{memberView.isActive && membershipOf(memberView)?.isActive ? "সক্রিয়" : "নিষ্ক্রিয়"}</dd></div><div className="sm:col-span-2"><dt className="text-muted-foreground">শেষ লগইন</dt><dd className="mt-1 font-medium">{formatDate(memberView.lastLoginAt)}</dd></div></dl> : null}<DialogFooter><Button className="cursor-pointer" variant="outline" onClick={() => setMemberView(null)}>বন্ধ করুন</Button></DialogFooter></DialogContent></Dialog>


    </div>
  );
}

function PermissionMatrix({ groups, selected }: { groups: Array<[string, WorkspacePermission[]]>; selected: Set<string> }) {
  const selectedCodes = useMemo(() => selected, [selected]);
  return <div className="space-y-3">{groups.map(([module, permissions]) => <section key={module} className="overflow-hidden rounded-xl border border-border"><header className="flex items-center justify-between bg-muted/60 px-4 py-2.5"><h4 className="text-sm font-semibold">{titleCase(module)}</h4><span className="text-xs text-muted-foreground">{permissions.filter((permission) => selectedCodes.has(permission.code)).length}/{permissions.length}</span></header><div className="grid gap-x-3 sm:grid-cols-2 lg:grid-cols-3">{permissions.sort((a, b) => ACTION_ORDER.indexOf(a.action) - ACTION_ORDER.indexOf(b.action)).map((permission) => <label key={permission.code} className="flex items-start gap-2.5 border-b border-border/60 px-4 py-3 text-sm"><input type="checkbox" className="mt-0.5 size-4 accent-primary" checked={selectedCodes.has(permission.code)} readOnly disabled /><span><span className="block font-medium">{actionLabels[permission.action] ?? titleCase(permission.action)}</span><span className="block text-xs text-muted-foreground">{permission.descriptionBn || permission.descriptionEn || permission.code}</span></span></label>)}</div></section>)}</div>;
}

function ScopePicker({ scopeAll, setScopeAll, selected, setSelected, canViewProperties, loading, error, properties, idPrefix }: { scopeAll: boolean; setScopeAll: (value: boolean) => void; selected: Set<string>; setSelected: (value: Set<string>) => void; canViewProperties: boolean; loading: boolean; error: string | null; properties: Array<{ id: string; name: string; code: string | null }>; idPrefix: string }) {
  return <fieldset className="space-y-2"><legend className="text-sm font-medium">Property scope</legend><label className="flex items-start gap-2 rounded-lg border border-border p-3 text-sm"><input type="radio" name={`${idPrefix}-scope`} checked={scopeAll} onChange={() => setScopeAll(true)} className="mt-0.5 accent-primary" /><span><span className="block font-medium">সব property</span><span className="block text-xs text-muted-foreground">এই role-এর permission সব workspace property-তে প্রযোজ্য হবে।</span></span></label><label className="flex items-start gap-2 rounded-lg border border-border p-3 text-sm"><input type="radio" name={`${idPrefix}-scope`} checked={!scopeAll} onChange={() => setScopeAll(false)} className="mt-0.5 accent-primary" /><span><span className="block font-medium">নির্দিষ্ট property</span><span className="block text-xs text-muted-foreground">শুধু বাছাই করা property-তে access থাকবে।</span></span></label>{!scopeAll ? <div className="max-h-48 space-y-1 overflow-y-auto rounded-lg border border-border p-2">{!canViewProperties ? <p className="p-2 text-xs text-destructive">নির্দিষ্ট property বাছতে `property.view` permission দরকার।</p> : loading ? <p className="p-2 text-xs text-muted-foreground">Property তালিকা আসছে…</p> : error ? <p role="alert" className="p-2 text-xs text-destructive">{error}</p> : properties.length === 0 ? <p className="p-2 text-xs text-muted-foreground">কোনো active property নেই।</p> : properties.map((property) => <label key={property.id} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-sm hover:bg-muted/50"><input type="checkbox" className="size-4 accent-primary" checked={selected.has(property.id)} onChange={(event) => { const next = new Set(selected); if (event.target.checked) next.add(property.id); else next.delete(property.id); setSelected(next); }} /><span>{property.name}</span>{property.code ? <span className="ml-auto text-xs text-muted-foreground">{property.code}</span> : null}</label>)}</div> : null}</fieldset>;
}


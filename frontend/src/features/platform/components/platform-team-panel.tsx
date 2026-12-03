"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BadgeCheck, Ban, Clipboard, MailPlus, Pencil, Plus, ShieldCheck, UserRound, UsersRound, X } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { ApiError } from "@/lib/api/api-error";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField, NativeSelect, textareaClass } from "@/components/common/form-field";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { deactivatePlatformRole, changePlatformUserRole, createPlatformInvite, getPlatformTeamRole, listPlatformInvites, listPlatformPermissions, listPlatformTeamRoles, listPlatformTeamUsers, revokePlatformInvite, savePlatformRole, setPlatformUserActive, type PlatformPermission, type PlatformRole } from "../api/platform-team.api";

const queryBase = ["platform", "team"] as const;
const dateLabel = (value: string | null) => value ? new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)) : "Never";
const errorLabel = (error: unknown) => error instanceof ApiError ? error.message : "Something went wrong. Please try again.";
const titleCase = (value: string) => value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());

function Metric({ label, value, icon: Icon, detail }: { label: string; value: number; icon: typeof UsersRound; detail: string }) {
  return <Card className="gap-0"><CardContent className="flex items-start justify-between gap-3 p-4"><div><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p><p className="mt-1 text-xs text-muted-foreground">{detail}</p></div><span className="grid size-9 place-items-center rounded-xl bg-primary/10 text-primary"><Icon className="size-4" aria-hidden="true" /></span></CardContent></Card>;
}

export function PlatformTeamPanel() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState("people");
  const [search, setSearch] = useState("");
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRoleId, setInviteRoleId] = useState("");
  const [createdInviteUrl, setCreatedInviteUrl] = useState("");
  const [roleEditor, setRoleEditor] = useState<"new" | string | null>(null);
  const [roleToDeactivate, setRoleToDeactivate] = useState<PlatformRole | null>(null);
  const [roleNameBn, setRoleNameBn] = useState("");
  const [roleNameEn, setRoleNameEn] = useState("");
  const [roleCode, setRoleCode] = useState("");
  const [roleDescription, setRoleDescription] = useState("");
  const [checkedPermissions, setCheckedPermissions] = useState<Set<string>>(new Set());

  const usersQuery = useQuery({ queryKey: [...queryBase, "users", search], queryFn: () => listPlatformTeamUsers(search) });
  const rolesQuery = useQuery({ queryKey: [...queryBase, "roles"], queryFn: listPlatformTeamRoles });
  const permissionsQuery = useQuery({ queryKey: [...queryBase, "permissions"], queryFn: listPlatformPermissions });
  const invitesQuery = useQuery({ queryKey: [...queryBase, "invites", search], queryFn: () => listPlatformInvites(search) });
  const detailQuery = useQuery({ queryKey: [...queryBase, "role", roleEditor], queryFn: () => getPlatformTeamRole(roleEditor!), enabled: typeof roleEditor === "string" });
  const permissionGroups = useMemo(() => {
    const groups = new Map<string, PlatformPermission[]>();
    for (const permission of permissionsQuery.data ?? []) groups.set(permission.module, [...(groups.get(permission.module) ?? []), permission]);
    return [...groups.entries()];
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
      queryClient.invalidateQueries({ queryKey: [...queryBase, "invites"] }),
    ]);
  }

  const inviteMutation = useMutation({
    mutationFn: createPlatformInvite,
    onSuccess: async (result) => { setCreatedInviteUrl(result.acceptUrl); toast.success("Invitation created", { description: `Send the setup link to ${result.email}.` }); await refreshTeam(); },
    onError: (error) => toast.error("Invitation could not be created", { description: errorLabel(error) }),
  });
  const revokeMutation = useMutation({ mutationFn: revokePlatformInvite, onSuccess: async () => { toast.success("Invitation revoked"); await refreshTeam(); }, onError: (error) => toast.error("Invitation could not be revoked", { description: errorLabel(error) }) });
  const roleMutation = useMutation({
    mutationFn: () => savePlatformRole(roleEditor === "new" ? null : roleEditor, {
      ...(roleEditor === "new" ? { code: roleCode.trim().toLowerCase() } : {}),
      nameBn: roleNameBn.trim(), nameEn: roleNameEn.trim(), description: roleDescription.trim() || null, permissionCodes: [...checkedPermissions],
    }),
    onSuccess: async () => { toast.success(roleEditor === "new" ? "Role created" : "Role updated"); setRoleEditor(null); await refreshTeam(); },
    onError: (error) => toast.error("Role could not be saved", { description: errorLabel(error) }),
  });
  const deactivateRoleMutation = useMutation({ mutationFn: deactivatePlatformRole, onSuccess: async () => { toast.success("Role deactivated"); setRoleToDeactivate(null); await refreshTeam(); }, onError: (error) => toast.error("Role could not be deactivated", { description: errorLabel(error) }) });
  const userRoleMutation = useMutation({ mutationFn: ({ id, roleId }: { id: string; roleId: string }) => changePlatformUserRole(id, roleId), onSuccess: async () => { toast.success("Team member role updated"); await refreshTeam(); }, onError: (error) => toast.error("Role could not be changed", { description: errorLabel(error) }) });
  const userStatusMutation = useMutation({ mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) => setPlatformUserActive(id, isActive), onSuccess: async (user) => { toast.success(user.isActive ? "Account activated" : "Account deactivated"); await refreshTeam(); }, onError: (error) => toast.error("Account status could not be changed", { description: errorLabel(error) }) });

  const activeUsers = usersQuery.data?.data.filter((user) => user.isActive).length ?? 0;
  const pendingInvites = invitesQuery.data?.data.length ?? 0;
  const customRoles = rolesQuery.data?.filter((role) => !role.isSystem).length ?? 0;

  async function copyInvite() {
    try { await navigator.clipboard.writeText(createdInviteUrl); toast.success("Invitation link copied"); }
    catch { toast.error("Could not copy link", { description: "Select and copy the link manually." }); }
  }

  function submitInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!inviteRoleId) return;
    inviteMutation.mutate({ email: inviteEmail.trim().toLowerCase(), roleId: inviteRoleId });
  }

  function submitRole(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!roleNameBn.trim() || !roleNameEn.trim() || (roleEditor === "new" && !/^[a-z][a-z0-9_]{1,59}$/.test(roleCode.trim().toLowerCase()))) return;
    roleMutation.mutate();
  }

  return (
    <div className="space-y-6">
      <section className="flex flex-col justify-between gap-5 rounded-2xl bg-primary p-6 text-primary-foreground sm:flex-row sm:items-center sm:p-8">
        <div><p className="text-xs font-semibold tracking-[0.15em] text-primary-foreground/70">PLATFORM ACCESS CONTROL</p><h1 className="mt-2 font-brand text-3xl">Platform team</h1><p className="mt-2 max-w-2xl text-sm text-primary-foreground/80">Manage platform accounts, invitations, roles and permissions.</p></div>
        <Button className="shrink-0 bg-background text-foreground hover:bg-background/90" onClick={() => { setInviteEmail(""); setInviteRoleId(rolesQuery.data?.find((role) => !role.isSuperAdmin)?.id ?? ""); setCreatedInviteUrl(""); setInviteOpen(true); }} disabled={!rolesQuery.data?.some((role) => !role.isSuperAdmin)}><MailPlus aria-hidden="true" /> Invite member</Button>
      </section>

      <section className="grid gap-3 sm:grid-cols-3" aria-label="Platform team summary">
        <Metric label="Active accounts" value={activeUsers} detail={`${usersQuery.data?.meta.total ?? 0} accounts total`} icon={UsersRound} />
        <Metric label="Custom roles" value={customRoles} detail={`${rolesQuery.data?.length ?? 0} active roles`} icon={ShieldCheck} />
        <Metric label="Pending invitations" value={pendingInvites} detail="Expire after 72 hours" icon={MailPlus} />
      </section>

      <Tabs value={tab} onValueChange={(value) => setTab(String(value))}>
        <TabsList className="grid h-auto w-full grid-cols-3 rounded-xl bg-muted p-1 sm:w-[34rem]">
          <TabsTrigger value="people" className="h-9">Team members</TabsTrigger><TabsTrigger value="roles" className="h-9">Roles &amp; permissions</TabsTrigger><TabsTrigger value="invites" className="h-9">Invitations</TabsTrigger>
        </TabsList>
        <TabsContent value="people" className="mt-4">
          <Card><CardHeader className="flex flex-col gap-3 border-b sm:flex-row sm:items-end sm:justify-between"><div><CardTitle>Platform accounts</CardTitle><CardDescription className="mt-1">Assign platform roles and manage account access.</CardDescription></div><Input className="sm:max-w-xs" placeholder="Search name or email" aria-label="Search team members" value={search} onChange={(event) => setSearch(event.target.value)} /></CardHeader>
            <CardContent className="p-0">
              {usersQuery.isLoading ? <p className="p-6 text-sm text-muted-foreground">Loading platform accounts…</p> : null}
              {usersQuery.isError ? <p role="alert" className="p-6 text-sm text-destructive">{errorLabel(usersQuery.error)}</p> : null}
              {usersQuery.data?.data.length === 0 ? <p className="p-8 text-center text-sm text-muted-foreground">No platform accounts found.</p> : null}
              {usersQuery.data && usersQuery.data.data.length > 0 ? <div className="overflow-x-auto"><table className="w-full min-w-[52rem] text-left text-sm"><thead className="bg-muted/50 text-xs text-muted-foreground"><tr><th className="px-5 py-3 font-medium">Member</th><th className="px-4 py-3 font-medium">Role</th><th className="px-4 py-3 font-medium">Last login</th><th className="px-4 py-3 font-medium">Status</th><th className="px-5 py-3 text-right font-medium">Access</th></tr></thead><tbody>{usersQuery.data.data.map((user) => <tr key={user.id} className="border-t border-border/70 hover:bg-muted/30">
                <td className="px-5 py-3"><div className="flex items-center gap-3"><span className="grid size-9 place-items-center rounded-full bg-primary/10 text-primary"><UserRound className="size-4" /></span><span><span className="block font-medium">{user.name}</span><span className="block text-xs text-muted-foreground">{user.email}</span></span></div></td>
                <td className="px-4 py-3"><NativeSelect aria-label={`Role for ${user.name}`} className="h-8 min-w-40" value={user.role.id} disabled={userRoleMutation.isPending} onChange={(event) => userRoleMutation.mutate({ id: user.id, roleId: event.target.value })}>{(rolesQuery.data ?? []).map((role) => <option key={role.id} value={role.id}>{role.nameEn}</option>)}</NativeSelect></td>
                <td className="px-4 py-3 text-xs text-muted-foreground">{dateLabel(user.lastLoginAt)}</td>
                <td className="px-4 py-3"><span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${user.isActive ? "bg-status-success-bg text-status-success-fg" : "bg-muted text-muted-foreground"}`}><span className={`size-1.5 rounded-full ${user.isActive ? "bg-status-success-fg" : "bg-muted-foreground"}`} />{user.isActive ? "Active" : "Inactive"}</span></td>
                <td className="px-5 py-3 text-right"><Button variant="outline" size="sm" disabled={userStatusMutation.isPending} onClick={() => userStatusMutation.mutate({ id: user.id, isActive: !user.isActive })}>{user.isActive ? <><Ban /> Deactivate</> : <><BadgeCheck /> Activate</>}</Button></td>
              </tr>)}</tbody></table><p className="border-t px-5 py-3 text-xs text-muted-foreground">Showing {usersQuery.data.data.length} of {usersQuery.data.meta.total} platform accounts</p></div> : null}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="roles" className="mt-4">
          <Card><CardHeader className="flex flex-col gap-3 border-b sm:flex-row sm:items-end sm:justify-between"><div><CardTitle>Roles &amp; permissions</CardTitle><CardDescription className="mt-1">Choose exactly which platform operations each custom role can access.</CardDescription></div><Button onClick={() => setRoleEditor("new")}><Plus /> New role</Button></CardHeader><CardContent className="p-0">
            {rolesQuery.isLoading ? <p className="p-6 text-sm text-muted-foreground">Loading platform roles…</p> : null}{rolesQuery.isError ? <p role="alert" className="p-6 text-sm text-destructive">{errorLabel(rolesQuery.error)}</p> : null}
            {rolesQuery.data?.map((role) => <div key={role.id} className="flex flex-col gap-4 border-b px-5 py-4 last:border-0 sm:flex-row sm:items-center"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-secondary text-secondary-foreground"><ShieldCheck className="size-5" /></span><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><p className="font-semibold">{role.nameEn}</p>{role.isSuperAdmin ? <span className="rounded-full bg-accent/30 px-2 py-0.5 text-[10px] font-semibold text-foreground">Full access</span> : role.isSystem ? <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">System</span> : <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-medium text-secondary-foreground">Custom</span>}</div><p className="mt-0.5 truncate text-sm text-muted-foreground">{role.description || role.code} · {role._count?.platformUsersByRole ?? 0} members · {role.isSuperAdmin ? "All permissions" : `${role._count?.platformRolePermissionsByRole ?? 0} permissions`}</p></div><div className="flex gap-2"><Button variant="outline" size="sm" onClick={() => setRoleEditor(role.id)} disabled={role.isSystem || role.isSuperAdmin}><Pencil /> Edit</Button>{!role.isSystem && !role.isSuperAdmin ? <Button variant="ghost" size="sm" className="text-destructive hover:bg-destructive/10" onClick={() => setRoleToDeactivate(role)}><X /> Deactivate</Button> : null}</div></div>)}
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="invites" className="mt-4">
          <Card><CardHeader className="flex flex-col gap-3 border-b sm:flex-row sm:items-end sm:justify-between"><div><CardTitle>Pending invitations</CardTitle><CardDescription className="mt-1">Invite links are one-time use and expire after 72 hours.</CardDescription></div><Button onClick={() => { setCreatedInviteUrl(""); setInviteOpen(true); }}><MailPlus /> Invite member</Button></CardHeader><CardContent className="p-0">
            {invitesQuery.isLoading ? <p className="p-6 text-sm text-muted-foreground">Loading invitations…</p> : null}{invitesQuery.isError ? <p role="alert" className="p-6 text-sm text-destructive">{errorLabel(invitesQuery.error)}</p> : null}
            {invitesQuery.data?.data.length === 0 ? <p className="p-8 text-center text-sm text-muted-foreground">No pending invitations.</p> : null}
            {invitesQuery.data?.data.map((invite) => <div key={invite.id} className="flex flex-col gap-3 border-b px-5 py-4 last:border-0 sm:flex-row sm:items-center"><span className="grid size-9 place-items-center rounded-lg bg-primary/10 text-primary"><MailPlus className="size-4" /></span><div className="min-w-0 flex-1"><p className="truncate font-medium">{invite.email}</p><p className="mt-0.5 text-xs text-muted-foreground">{invite.role.nameEn} · expires {dateLabel(invite.expiresAt)}</p></div><Button variant="outline" size="sm" disabled={revokeMutation.isPending} onClick={() => revokeMutation.mutate(invite.id)}><X /> Revoke</Button></div>)}
          </CardContent></Card>
        </TabsContent>
      </Tabs>

      <Dialog open={inviteOpen} onOpenChange={(open) => { setInviteOpen(open); if (!open) setCreatedInviteUrl(""); }}><DialogContent className="sm:max-w-lg"><DialogHeader><DialogTitle>{createdInviteUrl ? "Invitation ready to send" : "Invite a platform team member"}</DialogTitle><DialogDescription>{createdInviteUrl ? "Copy the one-time setup link and send it to the invited person." : "Choose a platform role. The invitee will set their name and password."}</DialogDescription></DialogHeader>{createdInviteUrl ? <div className="space-y-3"><Input readOnly value={createdInviteUrl} aria-label="Platform invitation link" /><Button className="w-full" variant="secondary" onClick={copyInvite}><Clipboard /> Copy invitation link</Button><p className="text-xs text-muted-foreground">For security, this link is shown only once and expires in 72 hours.</p></div> : <form id="platform-invite-form" className="space-y-4" onSubmit={submitInvite}><FormField id="platform-invite-email" label="Email address" required><Input id="platform-invite-email" type="email" autoComplete="email" value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} required /></FormField><FormField id="platform-invite-role" label="Platform role" required><NativeSelect id="platform-invite-role" value={inviteRoleId} onChange={(event) => setInviteRoleId(event.target.value)} required><option value="">Choose a role</option>{(rolesQuery.data ?? []).filter((role) => !role.isSuperAdmin).map((role) => <option key={role.id} value={role.id}>{role.nameEn}</option>)}</NativeSelect></FormField></form>}<DialogFooter><Button type="button" variant="outline" onClick={() => setInviteOpen(false)}>Close</Button>{!createdInviteUrl ? <Button form="platform-invite-form" type="submit" disabled={inviteMutation.isPending || !inviteRoleId}>{inviteMutation.isPending ? "Creating…" : "Create invitation"}<MailPlus /></Button> : null}</DialogFooter></DialogContent></Dialog>

      <Dialog open={roleEditor !== null} onOpenChange={(open) => { if (!open && !roleMutation.isPending) setRoleEditor(null); }}><DialogContent className="max-h-[92vh] overflow-hidden sm:max-w-5xl"><DialogHeader><DialogTitle>{roleEditor === "new" ? "Create platform role" : `Edit ${detailQuery.data?.nameEn ?? "platform role"}`}</DialogTitle><DialogDescription>Set a clear role name and select allowed platform actions. Super Admin permissions remain protected.</DialogDescription></DialogHeader>
        {roleEditor !== "new" && detailQuery.isLoading ? <p className="py-10 text-center text-sm text-muted-foreground">Loading role permissions…</p> : detailQuery.isError ? <p role="alert" className="py-6 text-sm text-destructive">{errorLabel(detailQuery.error)}</p> : <form id="platform-role-form" className="min-h-0 space-y-5 overflow-y-auto pr-1" onSubmit={submitRole}>
          <div className="grid gap-4 sm:grid-cols-2"><FormField id="platform-role-name-en" label="Role name" required><Input id="platform-role-name-en" value={roleNameEn} onChange={(event) => setRoleNameEn(event.target.value)} required minLength={2} maxLength={100} placeholder="e.g. Operations Manager" /></FormField><FormField id="platform-role-name-bn" label="বাংলা নাম" required><Input id="platform-role-name-bn" value={roleNameBn} onChange={(event) => setRoleNameBn(event.target.value)} required minLength={2} maxLength={100} placeholder="ভূমিকার বাংলা নাম" /></FormField>{roleEditor === "new" ? <FormField id="platform-role-code" label="Role code" required hint="Lowercase letters, numbers and underscores."><Input id="platform-role-code" value={roleCode} onChange={(event) => setRoleCode(event.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))} required pattern="[a-z][a-z0-9_]{1,59}" placeholder="operations_manager" /></FormField> : null}<FormField id="platform-role-description" label="Description" className={roleEditor === "new" ? "sm:col-span-2" : "sm:col-span-2"}><textarea id="platform-role-description" className={textareaClass} rows={2} maxLength={500} value={roleDescription} onChange={(event) => setRoleDescription(event.target.value)} placeholder="What this role can do" /></FormField></div>
          <div className="flex items-center justify-between gap-3"><div><h3 className="font-semibold">Permission matrix</h3><p className="text-xs text-muted-foreground">{checkedPermissions.size} permissions selected</p></div><Button type="button" size="sm" variant="outline" onClick={() => setCheckedPermissions(checkedPermissions.size === (permissionsQuery.data?.length ?? 0) ? new Set() : new Set((permissionsQuery.data ?? []).map((permission) => permission.code)))}>{checkedPermissions.size === (permissionsQuery.data?.length ?? 0) ? "Clear all" : "Select all"}</Button></div>
          {permissionsQuery.isLoading ? <p className="py-6 text-sm text-muted-foreground">Loading permission catalog…</p> : permissionsQuery.isError ? <p role="alert" className="text-sm text-destructive">{errorLabel(permissionsQuery.error)}</p> : <div className="space-y-3">{permissionGroups.map(([module, permissions]) => <section key={module} className="overflow-hidden rounded-xl border border-border"><header className="flex items-center justify-between bg-muted/60 px-4 py-2.5"><h4 className="text-sm font-semibold">{titleCase(module)}</h4><span className="text-xs text-muted-foreground">{permissions.filter((permission) => checkedPermissions.has(permission.code)).length} / {permissions.length}</span></header><div className="grid gap-1 p-3 sm:grid-cols-2 lg:grid-cols-3">{permissions.map((permission) => <label key={permission.code} className="flex cursor-pointer items-start gap-2.5 rounded-lg px-2 py-2 text-sm hover:bg-muted/60"><input type="checkbox" className="mt-0.5 size-4 accent-primary" checked={checkedPermissions.has(permission.code)} onChange={(event) => setCheckedPermissions((current) => { const next = new Set(current); if (event.target.checked) next.add(permission.code); else next.delete(permission.code); return next; })} /><span><span className="block font-medium">{titleCase(permission.action)}</span><span className="text-xs text-muted-foreground">{permission.descriptionEn ?? permission.code}</span></span></label>)}</div></section>)}</div>}
        </form>}
        <DialogFooter><Button type="button" variant="outline" onClick={() => setRoleEditor(null)} disabled={roleMutation.isPending}>Cancel</Button><Button form="platform-role-form" type="submit" disabled={roleMutation.isPending || (roleEditor !== "new" && !detailQuery.data)}>{roleMutation.isPending ? "Saving…" : roleEditor === "new" ? "Create role" : "Save role"}<ShieldCheck /></Button></DialogFooter>
      </DialogContent></Dialog>

      <Dialog open={Boolean(roleToDeactivate)} onOpenChange={(open) => { if (!open && !deactivateRoleMutation.isPending) setRoleToDeactivate(null); }}><DialogContent className="sm:max-w-md"><DialogHeader><DialogTitle>Deactivate role?</DialogTitle><DialogDescription>{roleToDeactivate?.nameEn} can only be deactivated after all users are reassigned and pending invitations are revoked.</DialogDescription></DialogHeader><DialogFooter><Button variant="outline" onClick={() => setRoleToDeactivate(null)}>Cancel</Button><Button variant="destructive" disabled={deactivateRoleMutation.isPending} onClick={() => roleToDeactivate && deactivateRoleMutation.mutate(roleToDeactivate.id)}>{deactivateRoleMutation.isPending ? "Deactivating…" : "Deactivate role"}</Button></DialogFooter></DialogContent></Dialog>
    </div>
  );
}

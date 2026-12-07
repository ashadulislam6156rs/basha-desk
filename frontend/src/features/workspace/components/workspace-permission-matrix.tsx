"use client";

import { useMemo } from "react";

export type MatrixPermission = { code: string; action: string; module: string };

const COLUMNS = [
  { key: "VIEW", label: "View", actions: ["VIEW"] },
  { key: "CREATE", label: "Create", actions: ["CREATE"] },
  { key: "UPDATE", label: "Update", actions: ["EDIT", "UPDATE"] },
  { key: "DELETE", label: "Delete", actions: ["DELETE"] },
  { key: "MANAGE", label: "Manage", actions: ["ARCHIVE", "RESTORE", "RESET", "APPROVE", "VOID", "ASSIGN"] },
  { key: "OTHER", label: "Other", actions: [] },
] as const;
type Column = (typeof COLUMNS)[number];

const KNOWN_ACTIONS = new Set(COLUMNS.flatMap((column) => column.actions as readonly string[]));
const belongsTo = (action: string, column: Column) => column.key === "OTHER" ? !KNOWN_ACTIONS.has(action) : (column.actions as readonly string[]).includes(action);
const titleCase = (value: string) => value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());

export function PermissionToggle({ checked, onChange, label, disabled = false }: { checked: boolean; onChange: (checked: boolean) => void; label: string; disabled?: boolean }) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} aria-disabled={disabled} tabIndex={disabled ? -1 : undefined} onClick={() => { if (!disabled) onChange(!checked); }} className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${checked ? "bg-primary" : "bg-muted-foreground/25"} ${disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"}`}><span className={`size-5 rounded-full bg-white shadow-sm transition-transform ${checked ? "translate-x-[22px]" : "translate-x-0.5"}`} /></button>;
}

export function WorkspacePermissionMatrix({ groups, selected, readOnly = false, canGrant, actionLabels, onChange }: {
  groups: Array<[string, MatrixPermission[]]>;
  selected: Set<string>;
  readOnly?: boolean;
  /** Whether the current user may turn this permission on. Already-selected ones can always be turned off. */
  canGrant?: (code: string) => boolean;
  actionLabels?: Record<string, string>;
  onChange?: (codes: string[], checked: boolean) => void;
}) {
  const allPermissions = useMemo(() => groups.flatMap(([, permissions]) => permissions), [groups]);
  const columns = useMemo(() => COLUMNS.filter((column) => allPermissions.some((permission) => belongsTo(permission.action, column))), [allPermissions]);
  const isLocked = (code: string, checked: boolean) => readOnly || (!checked && canGrant ? !canGrant(code) : false);
  // Bulk turn-on only affects permissions the user may grant; turning off is always allowed.
  const change = (codes: string[], checked: boolean) => onChange?.(checked && canGrant ? codes.filter((code) => canGrant(code)) : codes, checked);
  const actionLabel = (action: string) => actionLabels?.[action] ?? titleCase(action);

  return <div className="overflow-hidden rounded-xl border bg-background">
    <div className="overflow-x-auto">
      <table className="w-full min-w-[820px] border-collapse text-left text-sm">
        <thead className="bg-muted/60">
          <tr className="border-b">
            <th scope="col" className="w-[230px] px-4 py-3"><div className="flex items-center justify-between gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground"><span>Module</span><span className="text-[10px]">Full access</span></div></th>
            {columns.map((column) => {
              const codes = allPermissions.filter((permission) => belongsTo(permission.action, column)).map((permission) => permission.code);
              const count = codes.filter((code) => selected.has(code)).length;
              return <th key={column.key} scope="col" className={`px-3 py-2 text-center ${column.key === "OTHER" || column.key === "MANAGE" ? "min-w-[220px]" : "min-w-[92px]"}`}><div className="flex flex-col items-center gap-2"><span className="text-xs font-semibold text-muted-foreground">{column.label}</span><PermissionToggle checked={codes.length > 0 && count === codes.length} onChange={(checked) => change(codes, checked)} label={`Toggle all ${column.label} permissions`} disabled={readOnly} /></div></th>;
            })}
          </tr>
        </thead>
        <tbody>{groups.map(([module, permissions]) => {
          const moduleSelectedCount = permissions.filter((permission) => selected.has(permission.code)).length;
          return <tr key={module} className="border-b last:border-b-0 hover:bg-muted/20">
            <th scope="row" className="px-4 py-3 text-left"><div className="flex items-center justify-between gap-3"><div className="min-w-0"><span className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">{module.replaceAll("_", " ")}</span><span className="mt-0.5 block font-semibold">{titleCase(module)}</span><span className="mt-0.5 block text-[10px] font-normal tabular-nums text-muted-foreground">{moduleSelectedCount} / {permissions.length} enabled</span></div><PermissionToggle checked={permissions.length > 0 && moduleSelectedCount === permissions.length} onChange={(checked) => change(permissions.map((permission) => permission.code), checked)} label={`Full access to ${titleCase(module)}`} disabled={readOnly} /></div></th>
            {columns.map((column) => {
              const matches = permissions.filter((permission) => belongsTo(permission.action, column));
              return <td key={column.key} className="px-2 py-2 text-center"><div className={`flex min-h-9 flex-wrap items-center gap-1.5 ${column.key === "OTHER" || column.key === "MANAGE" ? "justify-start" : "justify-center"}`}>
                {matches.length === 0 ? <span aria-hidden="true" className="text-muted-foreground/40">—</span> : matches.map((permission) => {
                  const checked = selected.has(permission.code);
                  const toggle = <PermissionToggle checked={checked} onChange={(next) => onChange?.([permission.code], next)} label={`${module} ${permission.action}`} disabled={isLocked(permission.code, checked)} />;
                  return column.key === "OTHER" || column.key === "MANAGE" ? <span key={permission.code} className="inline-flex items-center gap-1.5 rounded-full border bg-background px-2 py-1"><span className="text-[11px]">{actionLabel(permission.action)}</span>{toggle}</span> : <span key={permission.code}>{toggle}</span>;
                })}
              </div></td>;
            })}
          </tr>;
        })}</tbody>
      </table>
    </div>
  </div>;
}

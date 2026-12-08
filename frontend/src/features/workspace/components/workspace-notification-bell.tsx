"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Check, CheckCheck, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useT, useUiLanguage } from "@/lib/ui-language";
import { deleteWorkspaceNotification, getUnreadNotificationCount, listWorkspaceNotifications, markAllWorkspaceNotificationsRead, markWorkspaceNotificationRead } from "../api/notifications.api";

const countKey = ["workspace", "notifications", "unread-count"] as const;
const listKey = ["workspace", "notifications", "list"] as const;

export function WorkspaceNotificationBell() {
  const { t } = useT(); const router = useRouter(); const qc = useQueryClient(); const root = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false); const { language: locale } = useUiLanguage();
  const count = useQuery({ queryKey: countKey, queryFn: getUnreadNotificationCount, refetchInterval: 30_000, staleTime: 15_000 });
  const items = useQuery({ queryKey: [...listKey, { pageSize: 10 }], queryFn: () => listWorkspaceNotifications({ page: 1, pageSize: 10, sort: "createdAt", order: "desc" }), enabled: open, refetchInterval: open ? 30_000 : false });
  const refresh = async () => Promise.all([qc.invalidateQueries({ queryKey: countKey }), qc.invalidateQueries({ queryKey: listKey })]);
  const markOne = useMutation({ mutationFn: markWorkspaceNotificationRead, onSuccess: refresh });
  const markAll = useMutation({ mutationFn: markAllWorkspaceNotificationsRead, onSuccess: async () => { qc.setQueryData(countKey, 0); await refresh(); } });
  const remove = useMutation({ mutationFn: deleteWorkspaceNotification, onSuccess: refresh });
  useEffect(() => {
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", outside); document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape); };
  }, []);
  const unread = count.data ?? items.data?.meta.unreadCount ?? 0;
  function openNotification(item: NonNullable<typeof items.data>["items"][number]) {
    if (!item.readAt) markOne.mutate(item.id);
    setOpen(false);
    const path = item.link?.startsWith("/") && !item.link.startsWith("//") ? item.link : null;
    if (path) router.push(path);
  }
  const date = (value: string) => new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "bn-BD", { dateStyle: "medium", timeZone: "Asia/Dhaka" }).format(new Date(value));
  return <div className="relative" ref={root}>
    <Button type="button" variant="ghost" size="icon" className="relative" aria-label={t("নোটিফিকেশন", "Notifications")} aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen((value) => !value)}>
      <Bell aria-hidden="true" className="size-5" />
      {unread > 0 ? <span className="absolute -right-0.5 -top-0.5 min-w-4 rounded-full bg-destructive px-1 text-center text-[10px] font-semibold leading-4 text-destructive-foreground">{unread > 99 ? "99+" : unread}</span> : null}
    </Button>
    {open ? <section role="dialog" aria-label={t("নোটিফিকেশন", "Notifications")} className="absolute right-0 top-full z-50 mt-2 w-[min(23rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-xl">
      <header className="flex items-center justify-between border-b px-4 py-3"><div><h2 className="text-sm font-semibold">{t("নোটিফিকেশন", "Notifications")}</h2><p className="text-xs text-muted-foreground">{unread} {t("টি অপঠিত", "unread")}</p></div><div className="flex items-center gap-1">{unread > 0 ? <Button size="sm" variant="ghost" onClick={() => markAll.mutate()} disabled={markAll.isPending}><CheckCheck />{t("সব পড়া হয়েছে", "Mark all read")}</Button> : null}<Button size="icon-sm" variant="ghost" aria-label={t("বন্ধ করুন", "Close")} onClick={() => setOpen(false)}><X /></Button></div></header>
      <div className="max-h-[min(70vh,28rem)] overflow-y-auto">
        {items.isLoading ? <p className="p-6 text-center text-sm text-muted-foreground">{t("নোটিফিকেশন আসছে…", "Loading notifications…")}</p> : items.isError ? <p role="alert" className="p-6 text-center text-sm text-destructive">{t("নোটিফিকেশন আনা যায়নি।", "Could not load notifications.")}</p> : items.data?.items.length ? items.data.items.map((item) => <div key={item.id} className={`flex items-start gap-2 border-b px-3 py-3 last:border-0 ${item.readAt ? "" : "bg-primary/5"}`}><button type="button" className="min-w-0 flex-1 text-left" onClick={() => openNotification(item)}><span className="flex items-start gap-2"><span className={`mt-1.5 size-2 shrink-0 rounded-full ${item.readAt ? "bg-transparent" : "bg-primary"}`} /><span className="min-w-0"><span className="block text-sm font-medium">{item.title}</span><span className="mt-0.5 line-clamp-2 block text-xs text-muted-foreground">{item.body}</span><span className="mt-1 block text-[11px] text-muted-foreground">{date(item.createdAt)}</span></span></span></button>{!item.readAt ? <Button size="icon-sm" variant="ghost" title={t("পড়া হয়েছে", "Mark read")} aria-label={t("পড়া হয়েছে", "Mark read")} onClick={() => markOne.mutate(item.id)}><Check /></Button> : null}<Button size="icon-sm" variant="ghost" title={t("সরান", "Dismiss")} aria-label={t("সরান", "Dismiss")} onClick={() => remove.mutate(item.id)}><X /></Button></div>) : <div className="px-4 py-10 text-center"><Bell className="mx-auto size-6 text-muted-foreground" /><p className="mt-2 text-sm text-muted-foreground">{t("এখনো কোনো নোটিফিকেশন নেই।", "You have no notifications yet.")}</p></div>}
      </div>
    </section> : null}
  </div>;
}

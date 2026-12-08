import { cleanParams } from "@/hooks/use-list-params";
import { apiClient } from "@/lib/api/axios-instance";
import type { ListParams, PageMeta } from "@/lib/api/types";

export type WorkspaceNotification = { id: string; title: string; body: string; link: string | null; readAt: string | null; createdAt: string };
export async function getUnreadNotificationCount() { const r = await apiClient.get<{ data: { unreadCount: number } }>("/notifications/unread-count"); return r.data.data.unreadCount; }
export async function listWorkspaceNotifications(params: ListParams) { const r = await apiClient.get<{ items: WorkspaceNotification[]; meta: PageMeta & { unreadCount: number } }>("/notifications", { params: cleanParams(params) }); return r.data; }
export async function markWorkspaceNotificationRead(id: string) { const r = await apiClient.post<{ data: WorkspaceNotification }>(`/notifications/${id}/read`); return r.data.data; }
export async function markAllWorkspaceNotificationsRead() { const r = await apiClient.post<{ data: { updated: number } }>("/notifications/read-all"); return r.data.data; }
export async function deleteWorkspaceNotification(id: string) { await apiClient.delete(`/notifications/${id}`); }

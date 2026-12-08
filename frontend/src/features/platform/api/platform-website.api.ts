import { apiClient } from "@/lib/api/axios-instance";
import type { WebsiteSettings } from "@/features/marketing/api/website-content.api";
import type { PageMeta } from "@/lib/api/types";

export type PlatformBlogPost = {
  id: string; slug: string; title: string; excerpt: string; content: string; coverImageUrl: string | null; tags: string[];
  status: "DRAFT" | "PUBLISHED"; publishedAt: string | null; createdAt: string; updatedAt: string;
  createdBy?: { id: string; name: string }; updatedBy?: { id: string; name: string } | null;
};

export async function getWebsiteSettings() {
  const response = await apiClient.get<{ settings: WebsiteSettings }>("/platform/website/settings");
  return response.data.settings;
}
export async function saveWebsiteSettings(settings: WebsiteSettings) {
  const response = await apiClient.put<{ settings: WebsiteSettings }>("/platform/website/settings", settings);
  return response.data.settings;
}
export async function uploadWebsiteImage(file: File) {
  const response = await apiClient.post<{ url: string }>("/platform/website/uploads", file, {
    headers: { "Content-Type": "application/octet-stream", "X-Image-Name": encodeURIComponent(file.name), "X-Image-Mime": file.type },
    timeout: 60_000,
  });
  return response.data.url;
}
export async function listAdminBlogPosts(params: { search?: string; status?: PlatformBlogPost["status"]; page?: number; pageSize?: number }) {
  const response = await apiClient.get<{ data: PlatformBlogPost[]; meta: PageMeta }>("/platform/website/blog-posts", { params });
  return response.data;
}
export async function saveBlogPost(id: string | null, input: Omit<PlatformBlogPost, "id" | "createdAt" | "updatedAt" | "publishedAt" | "createdBy" | "updatedBy">) {
  const response = id
    ? await apiClient.patch<{ post: PlatformBlogPost }>(`/platform/website/blog-posts/${id}`, input)
    : await apiClient.post<{ post: PlatformBlogPost }>("/platform/website/blog-posts", input);
  return response.data.post;
}
export async function deleteBlogPost(id: string) {
  await apiClient.delete(`/platform/website/blog-posts/${id}`);
}

export type AdminBlogComment = { id: string; name: string; body: string; hidden: boolean; createdAt: string };
export async function listBlogComments(postId: string) {
  const response = await apiClient.get<{ data: AdminBlogComment[] }>(`/platform/website/blog-posts/${postId}/comments`);
  return response.data.data;
}
export async function setBlogCommentHidden(id: string, hidden: boolean) {
  await apiClient.patch(`/platform/website/blog-comments/${id}`, { hidden });
}
export async function deleteBlogComment(id: string) {
  await apiClient.delete(`/platform/website/blog-comments/${id}`);
}

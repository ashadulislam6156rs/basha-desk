import { apiClient } from "@/lib/api/axios-instance";

/** পোস্ট খোলার সময় একবার ডাকুন: দেখার সংখ্যা বাড়ায় (একই ভিজিটর ৩০ মিনিটে একবার গণ্য) */
export async function recordBlogView(slug: string) {
  const response = await apiClient.post<{ viewCount: number; counted: boolean }>(`/site-content/blogs/${encodeURIComponent(slug)}/view`);
  return response.data.viewCount;
}

/** লাইভ আপডেট: slug → বর্তমান দেখার সংখ্যা */
export async function fetchBlogViews(slugs: string[]) {
  const response = await apiClient.get<{ views: Record<string, number> }>("/site-content/blog-views", { params: { slugs: slugs.join(",") } });
  return response.data.views;
}

export type BlogEngagement = { likes: number; loves: number; comments: number; mine: "LIKE" | "LOVE" | null };
export type BlogComment = { id: string; name: string; body: string; createdAt: string };

export async function fetchBlogEngagement(slug: string, visitorId: string) {
  const response = await apiClient.get<BlogEngagement>(`/site-content/blogs/${encodeURIComponent(slug)}/engagement`, { params: { visitorId } });
  return response.data;
}
export async function reactToBlog(slug: string, visitorId: string, type: "LIKE" | "LOVE") {
  const response = await apiClient.post<BlogEngagement>(`/site-content/blogs/${encodeURIComponent(slug)}/react`, { visitorId, type });
  return response.data;
}
export async function listBlogComments(slug: string) {
  const response = await apiClient.get<{ data: BlogComment[] }>(`/site-content/blogs/${encodeURIComponent(slug)}/comments`);
  return response.data.data;
}
export async function postBlogComment(slug: string, input: { visitorId: string; name: string; body: string; website?: string }) {
  const response = await apiClient.post<{ comment: BlogComment | null }>(`/site-content/blogs/${encodeURIComponent(slug)}/comments`, input);
  return response.data.comment;
}

import axios from "axios";
import { toApiError } from "./api-error";
import { notifySessionExpired } from "./session-expired";

/**
 * Browser API client. The backend determines tenant and user from host/cookie;
 * no tenant or authorization identity is inserted by the frontend.
 */
export const apiClient = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1",
  withCredentials: true,
  headers: { Accept: "application/json" },
  timeout: 15_000,
});

const developmentTenantStorageKey = "basha-desk-development-tenant-slug";

apiClient.interceptors.request.use((config) => {
  const developmentTenantSlug =
    process.env.NEXT_PUBLIC_DEVELOPMENT_TENANT_SLUG ??
    (typeof window !== "undefined"
      ? window.sessionStorage.getItem(developmentTenantStorageKey)
      : null);

  if (developmentTenantSlug) {
    config.headers.set("X-Tenant-Slug", developmentTenantSlug);
  }
  // Backend এর requireTrustedOrigin সব লেখার request এ এটা চায় (CSRF)
  if (config.method && !["get", "head", "options"].includes(config.method.toLowerCase())) {
    config.headers.set("X-Requested-With", "XMLHttpRequest");
  }
  return config;
});

export function persistDevelopmentTenantSlug(tenantSlug?: string) {
  if (typeof window === "undefined") return;
  if (tenantSlug) {
    window.sessionStorage.setItem(developmentTenantStorageKey, tenantSlug);
  }
}

export function clearDevelopmentTenantSlug() {
  if (typeof window !== "undefined") {
    window.sessionStorage.removeItem(developmentTenantStorageKey);
  }
}

apiClient.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    const apiError = toApiError(error);
    if (apiError.code === "ERR_UNAUTHENTICATED") notifySessionExpired(apiError);
    return Promise.reject(apiError);
  },
);

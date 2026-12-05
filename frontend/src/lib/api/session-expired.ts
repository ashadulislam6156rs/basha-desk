import { ApiError } from "./api-error";

let expiryHandled = false;

export function notifySessionExpired(error: ApiError) {
  if (typeof window === "undefined" || expiryHandled) return;
  if (window.location.pathname === "/login" || window.location.pathname === "/platform/login") return;

  expiryHandled = true;
  window.dispatchEvent(new CustomEvent("basha:session-expired", { detail: { code: error.code } }));
}

export function resetSessionExpiry() {
  expiryHandled = false;
}

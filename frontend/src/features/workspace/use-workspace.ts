"use client";

import { useCallback } from "react";
import { useAuth } from "@/features/auth/hooks/use-auth";
import type { AppLocale } from "@/lib/format";

/** লগইন করা staff, workspace, permission চেক ও ভাষা — shell এর ভেতরের পেজগুলোর জন্য। */
export function useWorkspace() {
  const auth = useAuth();
  const can = useCallback((permission: string) => auth.permissions.includes(permission), [auth.permissions]);
  const locale: AppLocale = auth.user?.locale === "en" ? "en" : "bn";
  return { ...auth, can, locale };
}

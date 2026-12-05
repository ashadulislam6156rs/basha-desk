"use client";

import { useCallback } from "react";
import { useAuth } from "@/features/auth/hooks/use-auth";
import { useUiLanguage } from "@/lib/ui-language";

/** লগইন করা staff, workspace, permission চেক ও ভাষা — shell এর ভেতরের পেজগুলোর জন্য। */
export function useWorkspace() {
  const auth = useAuth();
  const can = useCallback((permission: string) => auth.permissions.includes(permission), [auth.permissions]);
  // সংখ্যা/তারিখের ভাষা UI-র ভাষা অনুসরণ করে (বাংলা | EN toggle)
  const { language: locale } = useUiLanguage();
  return { ...auth, can, locale };
}

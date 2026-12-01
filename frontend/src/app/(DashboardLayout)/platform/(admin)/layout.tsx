import type { ReactNode } from "react";
import { PlatformAdminShell } from "@/features/platform/components/platform-admin-shell";

export default function PlatformAdminLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <PlatformAdminShell>{children}</PlatformAdminShell>;
}

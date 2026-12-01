import { Suspense, type ReactNode } from "react";
import {
  ShellSkeleton,
  WorkspaceShell,
} from "@/features/workspace/workspace-shell";

export default function WorkspaceLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  // Shell usePathname পড়ে; dynamic route (/properties/[id]) এ সেটা build এ অজানা, তাই Suspense
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <WorkspaceShell>{children}</WorkspaceShell>
    </Suspense>
  );
}

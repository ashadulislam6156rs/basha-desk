import type { ReactNode } from "react";

export default function WorkspaceLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <div className="min-h-full bg-muted/40">{children}</div>;
}

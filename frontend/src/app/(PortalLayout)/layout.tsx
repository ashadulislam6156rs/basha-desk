import type { ReactNode } from "react";

export default function PortalLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return <div className="min-h-full bg-background">{children}</div>;
}

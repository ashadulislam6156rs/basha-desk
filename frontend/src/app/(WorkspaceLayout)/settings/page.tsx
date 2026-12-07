import { WorkspaceAccessSettings } from "@/features/workspace/components/workspace-access-settings";

export const metadata = { title: "সেটিংস | Basha Desk" };

// WorkspaceShell session load না হওয়া পর্যন্ত children render করে না, তাই instant-navigation validation এ segment টি dropped হয়
export const instant = false;

export default function Page() {
  return <WorkspaceAccessSettings />;
}

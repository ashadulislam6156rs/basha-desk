import { ProfilePage } from "@/features/workspace/components/profile-page";

export const metadata = { title: "প্রোফাইল | Basha Desk" };

// WorkspaceShell session load না হওয়া পর্যন্ত children render করে না, তাই instant-navigation validation এ segment টি dropped হয়
export const instant = false;

export default function Page() {
  return <ProfilePage />;
}

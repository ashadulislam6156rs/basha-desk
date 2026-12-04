import { PlatformSupportPanel } from "@/features/platform/components/platform-support-panel";

export const metadata = { title: "Support access | Platform Admin | Basha Desk" };

export default function PlatformSupportPage() {
  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-semibold text-primary">CUSTOMER SUPPORT</p>
        <h1 className="mt-1 font-brand text-3xl">Support access</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">Support agent-কে কারণ ও মেয়াদ উল্লেখ করে সীমিত workspace access দিন, অথবা access revoke করুন।</p>
      </div>
      <PlatformSupportPanel />
    </div>
  );
}

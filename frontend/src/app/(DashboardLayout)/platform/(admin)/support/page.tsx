import { PlatformSupportPanel } from "@/features/platform/components/platform-support-panel";

export const metadata = { title: "Support access | Platform Admin | Basha Desk" };

export default function PlatformSupportPage() {
  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-semibold text-primary">গ্রাহক সাপোর্ট</p>
        <h1 className="mt-1 font-brand text-3xl">সাপোর্ট অ্যাক্সেস</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">সাপোর্ট এজেন্টকে কারণ ও মেয়াদ উল্লেখ করে সীমিত ওয়ার্কস্পেস অ্যাক্সেস দিন, অথবা অ্যাক্সেস প্রত্যাহার করুন।</p>
      </div>
      <PlatformSupportPanel />
    </div>
  );
}

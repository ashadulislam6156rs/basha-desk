import { PlatformOpsPanel } from "@/features/platform/components/platform-ops-panel";

export const metadata = { title: "Operations | Platform Admin | Basha Desk" };

export default function PlatformOpsPage() {
  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-semibold text-primary">সিস্টেম পরিচালনা</p>
        <h1 className="mt-1 font-brand text-3xl">অপারেশনস</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">নির্ধারিত জব রানের ইতিহাস দেখুন, অনুমোদিত জব হাতে চালান, এবং ব্যর্থ রান আবার চালান।</p>
      </div>
      <PlatformOpsPanel />
    </div>
  );
}

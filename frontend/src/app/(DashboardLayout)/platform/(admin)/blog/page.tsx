import { PlatformBlogPanel } from "@/features/platform/components/platform-blog-panel";

export const metadata = { title: "Blog | Platform Admin | Basha Desk" };

export default function PlatformBlogPage() {
  return <div className="space-y-6"><div><p className="text-sm font-semibold text-primary">কনটেন্ট ব্যবস্থাপনা</p><h1 className="mt-1 font-brand text-3xl">ব্লগ</h1><p className="mt-2 max-w-2xl text-sm text-muted-foreground">পাবলিক ব্লগ পোস্ট লিখুন, খসড়া হিসেবে রাখুন, এবং প্রকাশ/প্রকাশ বন্ধ করুন।</p></div><PlatformBlogPanel /></div>;
}

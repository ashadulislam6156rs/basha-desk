import { PlatformWebsiteSettingsPanel } from "@/features/platform/components/platform-website-settings-panel";

export const metadata = { title: "Website settings | Platform Admin | Basha Desk" };

export default function PlatformWebsiteSettingsPage() {
  return <div className="space-y-6"><div><p className="text-sm font-semibold text-primary">পাবলিক ওয়েবসাইট</p><h1 className="mt-1 font-brand text-3xl">ওয়েবসাইট সেটিংস</h1><p className="mt-2 max-w-2xl text-sm text-muted-foreground">লোগো, ফেভিকন, যোগাযোগ, সোশ্যাল লিংক ও SEO মেটাডেটা পরিচালনা করুন। ব্র্যান্ডের রং এখান থেকে বদলানো যায় না।</p></div><PlatformWebsiteSettingsPanel /></div>;
}

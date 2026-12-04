import { PlatformWebsiteSettingsPanel } from "@/features/platform/components/platform-website-settings-panel";

export const metadata = { title: "Website settings | Platform Admin | Basha Desk" };

export default function PlatformWebsiteSettingsPage() {
  return <div className="space-y-6"><div><p className="text-sm font-semibold text-primary">PUBLIC WEBSITE</p><h1 className="mt-1 font-brand text-3xl">Website settings</h1><p className="mt-2 max-w-2xl text-sm text-muted-foreground">Logo, favicon, যোগাযোগ, social link ও SEO metadata পরিচালনা করুন। Brand color এখান থেকে বদলানো যায় না।</p></div><PlatformWebsiteSettingsPanel /></div>;
}

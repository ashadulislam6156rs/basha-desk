import { PlatformTenantsPanel } from "@/features/platform/components/platform-tenants-panel";

export const metadata = { title: "Tenants | Platform Admin | Basha Desk" };

export default function PlatformTenantsPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-primary">WORKSPACE OPERATIONS</p>
          <h1 className="mt-1 font-brand text-3xl">Tenants & workspaces</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">Client workspace, domain, subscription ও Owner account এক জায়গা থেকে পরিচালনা করুন।</p>
        </div>
      </div>
      <PlatformTenantsPanel />
    </div>
  );
}

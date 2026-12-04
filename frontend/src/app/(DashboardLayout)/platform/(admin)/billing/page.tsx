import { PlatformBillingPanel } from "@/features/platform/components/platform-billing-panel";
import { PlatformPlansPanel } from "@/features/platform/components/platform-plans-panel";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export const metadata = { title: "Subscriptions & billing | Platform Admin | Basha Desk" };

export default function PlatformBillingPage() {
  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-semibold text-primary">REVENUE OPERATIONS</p>
        <h1 className="mt-1 font-brand text-3xl">Subscriptions & billing</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">Platform subscription invoice তৈরি, payment record এবং invoice status পরিচালনা করুন।</p>
      </div>
      <Tabs defaultValue="invoices">
        <TabsList><TabsTrigger value="invoices">Invoices</TabsTrigger><TabsTrigger value="plans">Plans & entitlements</TabsTrigger></TabsList>
        <TabsContent value="invoices"><PlatformBillingPanel /></TabsContent>
        <TabsContent value="plans"><PlatformPlansPanel /></TabsContent>
      </Tabs>
    </div>
  );
}

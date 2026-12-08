import { PlatformBillingPanel } from "@/features/platform/components/platform-billing-panel";
import { PlatformOffersPanel } from "@/features/platform/components/platform-offers-panel";
import { PlatformPlansPanel } from "@/features/platform/components/platform-plans-panel";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Gift, ReceiptText, Tags } from "lucide-react";

export const metadata = { title: "Subscriptions & billing | Platform Admin | Basha Desk" };

export default function PlatformBillingPage() {
  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-semibold text-primary">রাজস্ব পরিচালনা</p>
        <h1 className="mt-1 font-brand text-3xl">সাবস্ক্রিপশন ও বিলিং</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">প্ল্যাটফর্ম সাবস্ক্রিপশন ইনভয়েস তৈরি, পেমেন্ট রেকর্ড এবং ইনভয়েসের অবস্থা পরিচালনা করুন।</p>
      </div>
      <Tabs defaultValue="invoices">
        <TabsList className="gap-1 rounded-xl bg-primary/5 p-1"><TabsTrigger value="invoices" className="h-9 gap-2 rounded-lg px-3"><ReceiptText className="size-4" />&#2439;&#2472;&#2477;&#2527;&#2503;&#2488;</TabsTrigger><TabsTrigger value="plans" className="h-9 gap-2 rounded-lg px-3"><Tags className="size-4" />&#2474;&#2509;&#2482;&#2509;&#2479;&#2494;&#2472; &#2451; &#2488;&#2497;&#2476;&#2495;&#2471;&#2494;</TabsTrigger><TabsTrigger value="offers" className="h-9 gap-2 rounded-lg px-3"><Gift className="size-4" />অফার ও ক্যাম্পেইন</TabsTrigger></TabsList>
        <TabsContent value="invoices"><PlatformBillingPanel /></TabsContent>
        <TabsContent value="plans"><PlatformPlansPanel /></TabsContent>
        <TabsContent value="offers"><PlatformOffersPanel /></TabsContent>
      </Tabs>
    </div>
  );
}

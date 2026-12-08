import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { PaymentsPage } from "@/features/invoices/components/payments-page";

export const metadata = { title: "পেমেন্ট | Basha Desk" };

export default function Page() {
  return <Suspense fallback={<Skeleton className="h-96 w-full" />}><PaymentsPage /></Suspense>;
}

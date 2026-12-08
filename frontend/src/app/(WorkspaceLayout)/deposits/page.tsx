import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { DepositsPage } from "@/features/invoices/components/deposits-page";

export const metadata = { title: "জামানত | Basha Desk" };

export default function Page() {
  return <Suspense fallback={<Skeleton className="h-96 w-full" />}><DepositsPage /></Suspense>;
}

import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { InvoiceList } from "@/features/invoices/components/invoice-list";

export const metadata = { title: "ইনভয়েস | Basha Desk" };

export default function InvoicesPage() {
  // useSearchParams (URL এর তালিকা-অবস্থা) এর জন্য Suspense
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <InvoiceList />
    </Suspense>
  );
}

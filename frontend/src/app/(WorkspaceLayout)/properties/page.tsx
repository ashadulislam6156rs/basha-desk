import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { PropertyList } from "@/features/properties/components/property-list";

export const metadata = { title: "সম্পত্তি | Basha Desk" };

export default function PropertiesPage() {
  // useSearchParams (URL এর তালিকা-অবস্থা) এর জন্য Suspense
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <PropertyList />
    </Suspense>
  );
}

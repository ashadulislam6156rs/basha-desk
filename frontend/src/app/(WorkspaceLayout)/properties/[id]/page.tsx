import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { PropertyDetail } from "@/features/properties/components/property-detail";

export const metadata = { title: "সম্পত্তির বিস্তারিত | Basha Desk" };

// WorkspaceShell session load না হওয়া পর্যন্ত children render করে না, তাই instant-navigation validation এ segment টি dropped হয়
export const instant = false;

export default function PropertyDetailPage() {
  // id client এ useParams দিয়ে পড়া হয়; ডেটা session-নির্ভর, তাই server এ prerender নয়
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <PropertyDetail />
    </Suspense>
  );
}

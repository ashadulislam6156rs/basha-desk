import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { SpaceList } from "@/features/spaces/components/space-list";

export const metadata = { title: "ইউনিট | Basha Desk" };

export default function SpacesPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <SpaceList />
    </Suspense>
  );
}

import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { MaintenancePage } from "@/features/workspace/components/maintenance-page";
export const metadata = { title: "মেরামত | Basha Desk" };
export default function Page() { return <Suspense fallback={<Skeleton className="h-96 w-full" />}><MaintenancePage /></Suspense>; }

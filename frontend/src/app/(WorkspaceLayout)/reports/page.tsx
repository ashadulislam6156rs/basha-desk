import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { ReportsPage } from "@/features/expenses/components/reports-page";

export const metadata = { title: "রিপোর্ট | Basha Desk" };
export default function Page() { return <Suspense fallback={<Skeleton className="h-96 w-full" />}><ReportsPage /></Suspense>; }

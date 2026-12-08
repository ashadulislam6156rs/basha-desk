import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { NoticesPage } from "@/features/workspace/components/notices-page";
export const metadata = { title: "নোটিশ | Basha Desk" };
export default function Page() { return <Suspense fallback={<Skeleton className="h-96 w-full" />}><NoticesPage /></Suspense>; }

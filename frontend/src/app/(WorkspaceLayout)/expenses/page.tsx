import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { ExpensesPage } from "@/features/expenses/components/expenses-page";

export const metadata = { title: "খরচ | Basha Desk" };
export default function Page() { return <Suspense fallback={<Skeleton className="h-96 w-full" />}><ExpensesPage /></Suspense>; }

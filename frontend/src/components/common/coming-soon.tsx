import { Construction } from "lucide-react";
import { PageHeader } from "./page-header";
import { EmptyState } from "./states";

/** যে স্ক্রিন এখনো বানানো হয়নি: মেনুর লিংক 404 না দিয়ে পরিকল্পনা দেখায়। */
export function ComingSoon({ title, description, planId }: { title: string; description: string; planId: string }) {
  return (
    <>
      <PageHeader title={title} />
      <div className="rounded-xl border border-dashed border-border bg-card">
        <EmptyState icon={Construction} title="এই স্ক্রিন তৈরি হচ্ছে" description={`${description} (${planId})`} />
      </div>
    </>
  );
}

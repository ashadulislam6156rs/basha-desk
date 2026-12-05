import { Construction } from "lucide-react";
import { useT } from "@/lib/ui-language";
import { PageHeader } from "./page-header";
import { EmptyState } from "./states";

/** যে স্ক্রিন এখনো বানানো হয়নি: মেনুর লিংক 404 না দিয়ে পরিকল্পনা দেখায়। */
export function ComingSoon({ title, description, planId }: { title: string; description: string; planId: string }) {
  const { t } = useT();
  return (
    <>
      <PageHeader title={title} />
      <div className="rounded-xl border border-dashed border-border bg-card">
        <EmptyState icon={Construction} title={t("এই স্ক্রিন তৈরি হচ্ছে", "This screen is being built")} description={`${description} (${planId})`} />
      </div>
    </>
  );
}

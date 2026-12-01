import { BadgeCheck } from "lucide-react";
import { CtaBand, PageHero, SectionHeading } from "@/features/marketing/components/blocks";
import { ComparisonTable, Faq, PricingCards } from "@/features/marketing/components/pricing";
import { Reveal } from "@/features/marketing/components/reveal";

export const metadata = {
  title: "মূল্য",
  description: "Basha Desk এর প্যাকেজ ও মূল্য। সব প্যাকেজে প্রথম ১২ মাস ফ্রি, কোনো কার্ড লাগবে না।",
};

export default function PricingPage() {
  return (
    <>
      <PageHero eyebrow="মূল্য" title="সহজ মূল্য, কোনো লুকানো খরচ নেই" description="যে কোনো প্যাকেজ দিয়ে শুরু করুন, প্রথম ১২ মাস একদম ফ্রি। ব্যবসা বাড়লে এক ক্লিকে বড় প্যাকেজে যান।">
        <Reveal delay={250}>
          <ul className="mx-auto mt-8 flex max-w-3xl flex-wrap justify-center gap-x-6 gap-y-2 text-[15px] text-[#4a5f5d]">
            {["১২ মাস ফ্রি ট্রায়াল", "কার্ড লাগবে না", "যেকোনো সময় প্যাকেজ বদল", "মেয়াদ শেষেও ১৪ দিন সময়"].map((t) => (
              <li key={t} className="flex items-center gap-2">
                <BadgeCheck aria-hidden="true" className="size-5 text-[#15803d]" /> {t}
              </li>
            ))}
          </ul>
        </Reveal>
      </PageHero>

      <section className="pb-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <PricingCards />
          <Reveal>
            <p className="mt-8 text-center text-sm text-muted-foreground">সব মূল্য বাংলাদেশি টাকায়, মাসিক। বার্ষিক অগ্রিমে ছাড়ের জন্য যোগাযোগ করুন।</p>
          </Reveal>
        </div>
      </section>

      <section className="bg-[#f3f7f6] py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <SectionHeading eyebrow="তুলনা" title="কোন প্যাকেজে কী আছে" />
          <div className="mt-12">
            <ComparisonTable />
          </div>
        </div>
      </section>

      <section id="faq" className="scroll-mt-24 py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <SectionHeading eyebrow="প্রশ্ন ও উত্তর" title="মূল্য ও ট্রায়াল নিয়ে প্রশ্ন" />
          <div className="mt-12">
            <Faq />
          </div>
        </div>
      </section>

      <CtaBand />
    </>
  );
}

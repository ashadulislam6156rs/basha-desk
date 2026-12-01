import { HeartHandshake, Languages, Lightbulb, ShieldCheck } from "lucide-react";
import Image from "next/image";
import { CtaBand, PageHero, SectionHeading } from "@/features/marketing/components/blocks";
import { Reveal } from "@/features/marketing/components/reveal";
import { IMG, unsplash } from "@/features/marketing/content";

export const metadata = {
  title: "আমাদের সম্পর্কে",
  description: "Basha Desk কেন, কাদের জন্য, আর কোন নীতিতে তৈরি।",
};

const VALUES = [
  { icon: Languages, title: "বাংলা আগে", body: "ইংরেজি না জানলেও যেন পুরো সিস্টেম চালানো যায়। টাকা, তারিখ, রিসিট সব বাংলায়।" },
  { icon: Lightbulb, title: "সহজই আসল", body: "যে ফিচার বোঝাতে ট্রেনিং লাগে, সেটা আমরা আবার ভাবি। মোবাইলে এক হাতে চালানো যায় এমন নকশা।" },
  { icon: ShieldCheck, title: "বিশ্বাস ও নিরাপত্তা", body: "আপনার ভাড়াটিয়ার তথ্য আপনার আস্থা। এনক্রিপশন, আলাদা ডাটা আর অডিট শুরু থেকেই।" },
  { icon: HeartHandshake, title: "পাশে থাকা", body: "শুরুতে ডাটা আনা থেকে প্রতিদিনের প্রশ্ন: বাংলায়, ফোনে, মানুষের সাথে সাপোর্ট।" },
];

export default function AboutPage() {
  return (
    <>
      <PageHero
        eyebrow="আমাদের সম্পর্কে"
        title="বাংলাদেশের বাড়িওয়ালাদের জন্য, বাংলাদেশে তৈরি"
        description="ভাড়ার হিসাব রাখা সহজ হওয়া উচিত। Basha Desk সেই সহজ পথটা বানাচ্ছে: খাতা-কলমের চেনা কাজগুলোই, শুধু নির্ভুল আর স্বয়ংক্রিয়ভাবে।"
      />

      <section className="pb-24">
        <div className="mx-auto grid max-w-7xl items-center gap-16 px-4 sm:px-6 lg:grid-cols-2 lg:px-8">
          <Reveal animation="fade-right" className="relative">
            <div className="relative aspect-[4/3] overflow-hidden rounded-[2rem] shadow-2xl shadow-[#114f4d]/20">
              <Image src={unsplash(IMG.highFive, 1100)} alt="একসাথে কাজ করা টিম" fill sizes="(min-width: 1024px) 45vw, 90vw" className="object-cover" />
            </div>
            <div className="animate-float-slow absolute -right-4 -bottom-6 rounded-2xl bg-[#114f4d] px-6 py-5 text-white shadow-xl sm:-right-8">
              <p className="font-brand text-3xl font-extrabold text-[#f2bb6b]">১০০%</p>
              <p className="text-sm text-white/80">বাংলায় তৈরি অভিজ্ঞতা</p>
            </div>
          </Reveal>
          <div className="space-y-6 text-lg leading-relaxed text-[#4a5f5d]">
            {/* ⚠ নমুনা গল্প: প্রকাশের আগে আপনার আসল গল্প দিয়ে বদলান */}
            <SectionHeading align="left" eyebrow="আমাদের গল্প" title="খাতা থেকে শুরু" />
            <Reveal delay={150}>
              <p>
                ঢাকার একটা ছয়তলা বাড়ি। বারোটা ফ্ল্যাট, একটা খাতা, আর মাসের শুরুতে বাড়িওয়ালার ফোনে বারোবার কল। কে দিলো, কে বাকি, গ্যাসের বিল কার কত: সবটা মাথায় রাখতে হতো। একটা পাতা হারালে মাসের হিসাবই এলোমেলো।
              </p>
            </Reveal>
            <Reveal delay={250}>
              <p>
                বড় প্রপার্টি কোম্পানির জন্য দামি বিদেশি সফটওয়্যার আছে, কিন্তু সেগুলো ইংরেজিতে, বাংলাদেশের bKash-Nagad বা সার্ভিস চার্জের নিয়ম বোঝে না। আমরা এমন কিছু চেয়েছিলাম যা এক বাড়ির মালিক থেকে শত ইউনিটের কোম্পানি, সবার জন্য সহজ।
              </p>
            </Reveal>
            <Reveal delay={350}>
              <p className="font-semibold text-[#114f4d]">সেখান থেকেই Basha Desk: বাসা ও ভাড়ার সহজ হিসাব।</p>
            </Reveal>
          </div>
        </div>
      </section>

      <section className="bg-[#f3f7f6] py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <SectionHeading eyebrow="আমাদের নীতি" title="যেভাবে আমরা কাজ করি" />
          <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {VALUES.map(({ icon: Icon, title, body }, i) => (
              <Reveal key={title} delay={i * 100} className="group h-full rounded-3xl bg-white p-7 shadow-sm ring-1 ring-border transition hover:-translate-y-1.5 hover:shadow-xl">
                <span className="grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-[#e6a34b] to-[#f2bb6b] text-[#0b3b39] transition-transform group-hover:rotate-6">
                  <Icon aria-hidden="true" className="size-6" />
                </span>
                <h3 className="mt-6 font-brand text-xl font-bold text-[#0f1f1e]">{title}</h3>
                <p className="mt-2 leading-relaxed text-muted-foreground">{body}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <CtaBand />
    </>
  );
}

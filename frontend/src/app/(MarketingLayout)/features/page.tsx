import { Check } from "lucide-react";
import Image from "next/image";
import { AppPreview } from "@/features/marketing/components/app-preview";
import { CtaBand, PageHero, SectionHeading } from "@/features/marketing/components/blocks";
import { Reveal } from "@/features/marketing/components/reveal";
import { FEATURES, IMG, SECURITY, unsplash } from "@/features/marketing/content";
import { cn } from "@/lib/utils";

export const metadata = {
  title: "ফিচার",
  description: "সম্পত্তি, ভাড়াটিয়া, চুক্তি, অটো ইনভয়েস, bKash/Nagad আদায়, ডিপোজিট ও রিপোর্ট: Basha Desk এর সব ফিচার।",
};

const DEEP_DIVES = [
  {
    eyebrow: "সম্পত্তি ও ইউনিট",
    title: "বাড়ি থেকে প্রতিটি ফ্ল্যাট পর্যন্ত, সাজানো",
    body: "বাড়ি, বিল্ডিং, তলা আর ইউনিট: যেভাবে আসলে আছে সেভাবেই সাজান। প্রতিটি ইউনিটের রঙ দেখেই বুঝবেন কোনটা খালি, কোনটা ভাড়া দেওয়া, কোনটা মেরামতে।",
    points: ["ফ্ল্যাট, দোকান, অফিস, পার্কিং, রুম, সিট", "ভাড়া, সার্ভিস চার্জ, আয়তন, বেডরুম", "Excel থেকে একসাথে শত ইউনিট"],
    image: IMG.sunnyApartments,
  },
  {
    eyebrow: "চুক্তি ও ডিপোজিট",
    title: "চুক্তি চালু হলেই সব নিজে থেকে",
    body: "ভাড়াটিয়া, ইউনিট, তারিখ, ভাড়া আর চার্জ দিয়ে চুক্তি চালু করুন। ইউনিট সাথে সাথে 'ভাড়া দেওয়া' হয়, ডিপোজিটের খাতা খোলে, মাসিক ইনভয়েস শুরু হয়।",
    points: ["এক চুক্তিতে একাধিক ইউনিট", "গ্যাস, পানি, বিদ্যুৎ, পার্কিং চার্জ", "ডিপোজিট জমা, ফেরত, বাজেয়াপ্তের পূর্ণ রেকর্ড", "একই ইউনিটে দুটো চুক্তি অসম্ভব"],
    image: IMG.houseKey,
  },
  {
    eyebrow: "ইনভয়েস ও আদায়",
    title: "প্রতি মাসে ইনভয়েস, এক মিনিটে আদায়",
    body: "আপনার ঠিক করা দিনে ইনভয়েস তৈরি হয়ে ভাড়াটিয়ার মোবাইলে SMS যায়। টাকা এলে শুধু পরিমাণ আর মাধ্যম দিন, বাকি হিসাব সিস্টেমের।",
    points: ["মাসের মাঝে উঠলে/গেলে আনুপাতিক ভাড়া", "ক্যাশ, bKash, Nagad, Rocket, ব্যাংক", "বকেয়া হলে নিজে থেকেই চিহ্নিত", "ক্রমিক নম্বরের রিসিট"],
    image: IMG.cardPayment,
  },
  {
    eyebrow: "টিম ও অনুমতি",
    title: "প্রত্যেকে দেখবে শুধু নিজের কাজ",
    body: "ম্যানেজার, হিসাবরক্ষক, কেয়ারটেকার: প্রত্যেকের জন্য আলাদা অনুমতি, আর চাইলে শুধু নির্দিষ্ট বাড়ি। কে কী করলো তার পুরো রেকর্ড থাকে।",
    points: ["তৈরি করা রোল: মালিক, ম্যানেজার, হিসাবরক্ষক, কেয়ারটেকার", "নিজের মতো রোল বানান", "প্রপার্টি-ভিত্তিক সীমা"],
    image: IMG.team,
  },
];

export default function FeaturesPage() {
  return (
    <>
      <PageHero eyebrow="ফিচার" title="ভাড়া ব্যবসার পুরো কাজ, এক সিস্টেমে" description="আজ যা খাতা, ক্যালকুলেটর আর ফোনে হয়, তার সবটা এখানে: আরও দ্রুত, নির্ভুল আর নিরাপদে।">
        <Reveal animation="zoom-in" delay={200} className="mx-auto mt-14 max-w-5xl">
          <AppPreview />
        </Reveal>
      </PageHero>

      <section className="py-24">
        <div className="mx-auto max-w-7xl space-y-28 px-4 sm:px-6 lg:px-8">
          {DEEP_DIVES.map((d, i) => (
            <div key={d.title} className="grid items-center gap-12 lg:grid-cols-2 lg:gap-20">
              <Reveal animation={i % 2 ? "fade-left" : "fade-right"} className={cn("relative", i % 2 && "lg:order-2")}>
                <div aria-hidden="true" className={cn("absolute -inset-4 -z-10 rounded-[2.5rem]", i % 2 ? "rotate-2 bg-[#e6a34b]/15" : "-rotate-2 bg-[#114f4d]/10")} />
                <div className="relative aspect-[4/3] overflow-hidden rounded-[2rem] shadow-xl">
                  <Image src={unsplash(d.image, 1100)} alt={d.eyebrow} fill sizes="(min-width: 1024px) 45vw, 90vw" className="object-cover" />
                </div>
              </Reveal>
              <div>
                <SectionHeading align="left" eyebrow={d.eyebrow} title={d.title} description={d.body} />
                <ul className="mt-8 grid gap-3 sm:grid-cols-2">
                  {d.points.map((p, j) => (
                    <Reveal as="li" key={p} delay={j * 80} className="flex gap-2.5 rounded-xl bg-[#f3f7f6] px-4 py-3 text-sm font-medium">
                      <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[#15803d]" />
                      {p}
                    </Reveal>
                  ))}
                </ul>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-[#f3f7f6] py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <SectionHeading eyebrow="সব এক নজরে" title="প্রতিটি মডিউল" />
          <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map(({ icon: Icon, title, body }, i) => (
              <Reveal key={title} delay={(i % 4) * 80} className="h-full rounded-2xl bg-white p-6 shadow-sm ring-1 ring-border transition hover:-translate-y-1 hover:shadow-lg">
                <Icon aria-hidden="true" className="size-7 text-primary" />
                <h3 className="mt-4 font-semibold text-[#0f1f1e]">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{body}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section id="security" className="scroll-mt-24 py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <SectionHeading eyebrow="নিরাপত্তা" title="ভাড়াটিয়ার তথ্য, আপনার দায়িত্ব: আমরা পাশে আছি" description="NID ও মোবাইলের মতো সংবেদনশীল তথ্য রাখতে হয় বলেই নিরাপত্তা শুরু থেকে নকশায়।" />
          <div className="mt-14 grid gap-6 md:grid-cols-3">
            {SECURITY.map(({ icon: Icon, title, body }, i) => (
              <Reveal key={title} delay={i * 120} className="rounded-3xl border border-border bg-white p-8 text-center shadow-sm">
                <span className="mx-auto grid size-16 place-items-center rounded-2xl bg-[#114f4d] text-white shadow-lg shadow-[#114f4d]/25">
                  <Icon aria-hidden="true" className="size-7" />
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

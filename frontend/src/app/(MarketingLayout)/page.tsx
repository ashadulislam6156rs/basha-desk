import { ArrowRight, BadgeCheck, CalendarCheck, Check, CircleCheck, FileWarning, NotebookPen, PhoneOff, Receipt, Sparkles, Wallet, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Money } from "@/components/common/money";
import { AppPreview } from "@/features/marketing/components/app-preview";
import { CtaBand, SectionHeading } from "@/features/marketing/components/blocks";
import { CountUp } from "@/features/marketing/components/count-up";
import { Faq, PricingCards } from "@/features/marketing/components/pricing";
import { Reveal } from "@/features/marketing/components/reveal";
import { FAQS, FEATURES, IMG, PILLARS, SECURITY, STATS, STEPS, unsplash, USE_CASES } from "@/features/marketing/content";

const TYPES = ["ফ্ল্যাট", "দোকান", "অফিস স্পেস", "পার্কিং", "মেস ও সিট", "শপিং কমপ্লেক্স", "রুম", "গোডাউন", "ব্যাচেলর বাসা", "কমার্শিয়াল ফ্লোর"];

export default function HomePage() {
  return (
    <>
      <Hero />
      <TypesMarquee />
      <BeforeAfter />
      <Features />
      <Preview />
      <HowItWorks />
      <UseCases />
      <Collections />
      <Stats />
      <Security />
      <section className="bg-[#f3f7f6] py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <SectionHeading eyebrow="মূল্য" title="যত বড় ব্যবসা, তত বড় প্যাকেজ" description="সব প্যাকেজেই প্রথম ১২ মাস ফ্রি। পরে মাসিক বিল, যেকোনো সময় বদলানো যায়।" />
          <div className="mt-16">
            <PricingCards />
          </div>
          <Reveal className="mt-10 text-center">
            <Link href="/pricing" className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline">
              সব সুবিধার পূর্ণ তুলনা দেখুন <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </Reveal>
        </div>
      </section>
      <section className="py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <SectionHeading eyebrow="প্রশ্ন ও উত্তর" title="যা সবাই জানতে চান" />
          <div className="mt-12">
            <Faq items={FAQS.slice(0, 5)} />
          </div>
        </div>
      </section>
      <CtaBand />
    </>
  );
}

function Hero() {
  return (
    <section className="relative overflow-hidden bg-gradient-to-br from-[#e6f3f1] via-[#f7faf9] to-[#fdf3e3] pt-32 pb-20 lg:pt-40 lg:pb-28">
      <div aria-hidden="true" className="animate-blob pointer-events-none absolute -top-32 -left-32 size-[30rem] rounded-full bg-[#4fc3b8]/25 blur-3xl" />
      <div aria-hidden="true" className="animate-blob pointer-events-none absolute top-1/3 -right-40 size-[32rem] rounded-full bg-[#e6a34b]/20 blur-3xl [animation-delay:-7s]" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_1px_1px,rgb(17_79_77/0.07)_1px,transparent_0)] [background-size:26px_26px] [mask-image:linear-gradient(to_bottom,black,transparent)]" />

      <div className="relative mx-auto grid max-w-7xl items-center gap-16 px-4 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:px-8">
        <div>
          <Reveal animation="fade-down">
            <p className="inline-flex items-center gap-2 rounded-full border border-[#e6a34b]/40 bg-white/80 px-4 py-1.5 text-sm font-semibold text-[#9a5b0b] shadow-sm backdrop-blur">
              <Sparkles aria-hidden="true" className="size-4 text-[#e6a34b]" />
              ১২ মাস সম্পূর্ণ ফ্রি · কোনো কার্ড লাগবে না
            </p>
          </Reveal>
          <Reveal delay={100}>
            <h1 className="mt-6 font-brand text-[2.6rem] leading-[1.12] font-extrabold text-[#0f1f1e] sm:text-6xl lg:text-[4.1rem]">
              বাসা ভাড়ার সব হিসাব,{" "}
              <span className="relative whitespace-nowrap text-[#114f4d]">
                এক জায়গায়
                <svg aria-hidden="true" viewBox="0 0 300 18" className="absolute -bottom-2 left-0 w-full text-[#e6a34b]" preserveAspectRatio="none">
                  <path d="M2 14 C 80 2, 220 2, 298 12" fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round" />
                </svg>
              </span>
            </h1>
          </Reveal>
          <Reveal delay={200}>
            <p className="mt-7 max-w-xl text-lg leading-relaxed text-[#4a5f5d] sm:text-xl">
              ভাড়াটিয়া, চুক্তি, মাসিক ইনভয়েস, bKash-Nagad আদায় আর বকেয়ার তালিকা। খাতা-কলমের ঝামেলা ছাড়াই, পুরোপুরি বাংলায়, মোবাইল থেকেই।
            </p>
          </Reveal>
          <Reveal delay={300}>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <Link
                href="/contact?topic=trial"
                className="group inline-flex items-center justify-center gap-2 rounded-full bg-[#114f4d] px-8 py-4 text-lg font-bold text-white shadow-xl shadow-[#114f4d]/30 transition hover:-translate-y-0.5 hover:bg-[#0b3b39]"
              >
                ফ্রি শুরু করুন
                <ArrowRight aria-hidden="true" className="size-5 transition-transform group-hover:translate-x-1" />
              </Link>
              <Link
                href="/contact?topic=demo"
                className="inline-flex items-center justify-center gap-2 rounded-full border-2 border-[#114f4d]/15 bg-white/70 px-8 py-4 text-lg font-semibold text-[#114f4d] backdrop-blur transition hover:border-[#114f4d]/40 hover:bg-white"
              >
                <CalendarCheck aria-hidden="true" className="size-5" />
                ডেমো দেখুন
              </Link>
            </div>
          </Reveal>
          <Reveal delay={400}>
            <ul className="mt-9 flex flex-wrap gap-x-6 gap-y-2 text-[15px] text-[#4a5f5d]">
              {["পুরোপুরি বাংলায়", "মোবাইলেই চলে", "ডাটা এনক্রিপ্টেড ও আলাদা"].map((t) => (
                <li key={t} className="flex items-center gap-2">
                  <BadgeCheck aria-hidden="true" className="size-5 text-[#15803d]" />
                  {t}
                </li>
              ))}
            </ul>
          </Reveal>
        </div>

        <Reveal animation="fade-left" delay={200} className="relative mx-auto w-full max-w-xl">
          <div className="relative aspect-[4/5] overflow-hidden rounded-[2.5rem] shadow-2xl shadow-[#114f4d]/25 ring-8 ring-white">
            <Image src={unsplash(IMG.heroBuilding, 1200)} alt="আধুনিক অ্যাপার্টমেন্ট ভবন" fill priority sizes="(min-width: 1024px) 40vw, 90vw" className="object-cover" />
            <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-[#0b2e2c]/60 via-transparent to-transparent" />
          </div>

          {/* ভাসমান কার্ড */}
          <div className="animate-float absolute top-10 -left-4 w-60 rounded-2xl bg-white/95 p-4 shadow-xl ring-1 ring-black/5 backdrop-blur sm:-left-12">
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-xl bg-status-success-bg">
                <Wallet aria-hidden="true" className="size-5 text-status-success-fg" />
              </span>
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">ভাড়া আদায় · bKash</p>
                <Money value="28080.00" className="font-bold text-[#0f1f1e]" />
              </div>
            </div>
          </div>
          <div className="animate-float-slow absolute -right-3 bottom-28 w-56 rounded-2xl bg-white/95 p-4 shadow-xl ring-1 ring-black/5 backdrop-blur [animation-delay:-3s] sm:-right-10">
            <p className="text-xs text-muted-foreground">এই মাসের ইনভয়েস</p>
            <p className="mt-1 font-brand text-2xl font-bold text-[#114f4d]">১৮টি তৈরি</p>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-secondary">
              <div className="h-full w-[78%] rounded-full bg-gradient-to-r from-[#114f4d] to-[#4fc3b8]" />
            </div>
            <p className="mt-1.5 text-[11px] text-muted-foreground">৭৮% আদায় সম্পন্ন</p>
          </div>
          <div className="animate-float absolute -bottom-6 left-8 flex items-center gap-2 rounded-full bg-[#114f4d] px-4 py-2.5 text-sm font-semibold text-white shadow-xl [animation-delay:-1.5s]">
            <CircleCheck aria-hidden="true" className="size-4 text-[#f2bb6b]" />
            SMS রিমাইন্ডার পাঠানো হয়েছে
          </div>
        </Reveal>
      </div>
    </section>
  );
}

function TypesMarquee() {
  const row = [...TYPES, ...TYPES];
  return (
    <section aria-label="যে কোনো ধরনের ভাড়া" className="border-y border-border bg-white py-6">
      <div className="relative overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_10%,black_90%,transparent)]">
        <ul className="animate-marquee flex w-max gap-4">
          {row.map((t, i) => (
            <li key={`${t}-${i}`} aria-hidden={i >= TYPES.length} className="flex items-center gap-4 font-brand text-xl font-semibold whitespace-nowrap text-[#114f4d]/70">
              {t}
              <span aria-hidden="true" className="size-2 rounded-full bg-[#e6a34b]" />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function BeforeAfter() {
  const before = [
    { icon: NotebookPen, text: "খাতায় হিসাব, পাতা হারালেই সব শেষ" },
    { icon: PhoneOff, text: "কে কত বাকি, মনে রাখা আর ফোন করে মনে করানো" },
    { icon: FileWarning, text: "ডিপোজিট কত নেওয়া হয়েছিল, কেউ জানে না" },
    { icon: Receipt, text: "রিসিট হাতে লেখা, হিসাব মেলে না" },
  ];
  const after = ["প্রতি মাসে ইনভয়েস নিজে থেকেই তৈরি", "বকেয়া হলে ভাড়াটিয়াকে বাংলায় SMS", "ডিপোজিটের প্রতিটি টাকার রেকর্ড", "এক ক্লিকে রিসিট, ক্রমিক নম্বরসহ"];
  return (
    <section className="py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeading eyebrow="কেন Basha Desk" title="খাতা-কলম থেকে এক ধাপে এগিয়ে" description="বাংলাদেশের বাড়িওয়ালাদের প্রতিদিনের ঝামেলা দেখেই প্রতিটি ফিচার তৈরি।" />
        <div className="mt-16 grid gap-6 lg:grid-cols-2">
          <Reveal animation="fade-right" className="rounded-3xl border border-[#fecaca] bg-[#fff7f7] p-8">
            <p className="inline-flex items-center gap-2 rounded-full bg-status-danger-bg px-3 py-1 text-sm font-semibold text-status-danger-fg">
              <X aria-hidden="true" className="size-4" /> আগে
            </p>
            <ul className="mt-6 space-y-5">
              {before.map(({ icon: Icon, text }) => (
                <li key={text} className="flex items-start gap-4">
                  <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-white shadow-sm">
                    <Icon aria-hidden="true" className="size-5 text-status-danger-fg" />
                  </span>
                  <span className="pt-2.5 text-[#4a5f5d]">{text}</span>
                </li>
              ))}
            </ul>
          </Reveal>
          <Reveal animation="fade-left" className="relative overflow-hidden rounded-3xl bg-[#114f4d] p-8 text-white">
            <Image src={unsplash(IMG.balconies, 1000)} alt="" fill sizes="(min-width: 1024px) 45vw, 90vw" className="object-cover opacity-15" />
            <div className="relative">
              <p className="inline-flex items-center gap-2 rounded-full bg-[#e6a34b] px-3 py-1 text-sm font-bold text-[#0b3b39]">
                <Check aria-hidden="true" className="size-4" /> Basha Desk এ
              </p>
              <ul className="mt-6 space-y-5">
                {after.map((text, i) => (
                  <Reveal as="li" key={text} delay={150 + i * 100} className="flex items-start gap-4">
                    <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-white/10 ring-1 ring-white/20">
                      <CircleCheck aria-hidden="true" className="size-5 text-[#f2bb6b]" />
                    </span>
                    <span className="pt-2.5 font-medium">{text}</span>
                  </Reveal>
                ))}
              </ul>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

function Features() {
  return (
    <section id="features" className="scroll-mt-24 bg-[#f3f7f6] py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeading eyebrow="ফিচার" title="ভাড়া ব্যবসার যা যা লাগে, সব আছে" description="সম্পত্তি থেকে রিসিট পর্যন্ত পুরো কাজ একটা সিস্টেমে।" />
        <div className="mt-16 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map(({ icon: Icon, title, body }, i) => (
            <Reveal key={title} delay={(i % 4) * 90} className="group h-full">
              <div className="relative h-full overflow-hidden rounded-3xl border border-border bg-white p-7 transition duration-300 hover:-translate-y-1.5 hover:border-[#114f4d]/30 hover:shadow-xl hover:shadow-[#114f4d]/10">
                <div aria-hidden="true" className="absolute -top-10 -right-10 size-28 rounded-full bg-[#e6a34b]/10 transition-transform duration-500 group-hover:scale-150" />
                <span className="relative grid size-14 place-items-center rounded-2xl bg-[#114f4d] text-white shadow-lg shadow-[#114f4d]/25 transition-transform duration-300 group-hover:-rotate-6">
                  <Icon aria-hidden="true" className="size-6" />
                </span>
                <h3 className="relative mt-6 font-brand text-xl font-bold text-[#0f1f1e]">{title}</h3>
                <p className="relative mt-2 leading-relaxed text-muted-foreground">{body}</p>
              </div>
            </Reveal>
          ))}
        </div>
        <Reveal className="mt-10 text-center">
          <Link href="/features" className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline">
            সব ফিচার বিস্তারিত <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </Reveal>
      </div>
    </section>
  );
}

function Preview() {
  return (
    <section className="relative overflow-hidden py-24">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-1/2 h-[60%] -translate-y-1/2 bg-gradient-to-r from-[#114f4d]/5 via-[#e6a34b]/10 to-[#114f4d]/5 blur-2xl" />
      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeading eyebrow="এক নজরে" title="পুরো ব্যবসা, একটা ড্যাশবোর্ডে" description="কত আদায় হলো, কে বাকি, কোন ইউনিট খালি: সকালে চা খেতে খেতেই জেনে নিন।" />
        <Reveal animation="zoom-in" duration={1000} className="mx-auto mt-16 max-w-5xl">
          <AppPreview />
        </Reveal>
        <div className="mx-auto mt-14 grid max-w-5xl gap-6 md:grid-cols-3">
          {PILLARS.map(({ icon: Icon, title, body }, i) => (
            <Reveal key={title} delay={i * 120} className="flex gap-4">
              <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-[#e6a34b]/15 text-[#9a5b0b]">
                <Icon aria-hidden="true" className="size-6" />
              </span>
              <div>
                <h3 className="font-semibold text-[#0f1f1e]">{title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{body}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

function HowItWorks() {
  return (
    <section id="how-it-works" className="scroll-mt-24 bg-[#0b2e2c] py-24 text-white">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <Reveal>
            <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-sm font-semibold text-[#f2bb6b]">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-[#e6a34b]" /> কীভাবে কাজ করে
            </p>
          </Reveal>
          <Reveal delay={80}>
            <h2 className="mt-4 font-brand text-3xl leading-tight font-bold sm:text-4xl lg:text-[2.75rem]">৪ ধাপে শুরু, তারপর নিশ্চিন্ত</h2>
          </Reveal>
        </div>
        <div className="relative mt-16">
        <div aria-hidden="true" className="absolute top-9 right-[12%] left-[12%] hidden h-px bg-gradient-to-r from-transparent via-[#e6a34b]/60 to-transparent lg:block" />
        <ol className="relative grid gap-10 md:grid-cols-2 lg:grid-cols-4 lg:gap-6">
          {STEPS.map(({ title, body, icon: Icon }, i) => (
            <Reveal as="li" key={title} delay={i * 150} className="relative text-center">
              <div className="relative mx-auto grid size-[4.5rem] place-items-center rounded-2xl bg-gradient-to-br from-[#e6a34b] to-[#f2bb6b] text-[#0b3b39] shadow-lg shadow-[#e6a34b]/30">
                <Icon aria-hidden="true" className="size-8" />
                <span className="absolute -top-2 -right-2 grid size-7 place-items-center rounded-full bg-white font-brand text-sm font-bold text-[#114f4d]">{["১", "২", "৩", "৪"][i]}</span>
              </div>
              <h3 className="mt-6 font-brand text-xl font-bold">{title}</h3>
              <p className="mx-auto mt-2 max-w-xs leading-relaxed text-white/70">{body}</p>
            </Reveal>
          ))}
        </ol>
        </div>
      </div>
    </section>
  );
}

function UseCases() {
  return (
    <section className="py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeading eyebrow="কাদের জন্য" title="এক বাড়ি থেকে শত ইউনিট, সবার জন্য" />
        <div className="mt-16 grid gap-8 lg:grid-cols-3">
          {USE_CASES.map((u, i) => (
            <Reveal key={u.title} delay={i * 120} className="group h-full">
              <article className="flex h-full flex-col overflow-hidden rounded-3xl border border-border bg-white shadow-sm transition duration-300 hover:-translate-y-1.5 hover:shadow-2xl hover:shadow-[#114f4d]/15">
                <div className="relative aspect-[16/10] overflow-hidden">
                  <Image src={unsplash(u.image, 900)} alt={u.title} fill sizes="(min-width: 1024px) 30vw, 90vw" className="object-cover transition-transform duration-700 group-hover:scale-110" />
                  <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-[#0b2e2c]/70 to-transparent" />
                  <h3 className="absolute bottom-4 left-5 font-brand text-2xl font-bold text-white">{u.title}</h3>
                </div>
                <div className="flex flex-1 flex-col p-6">
                  <p className="leading-relaxed text-muted-foreground">{u.body}</p>
                  <ul className="mt-5 space-y-2.5">
                    {u.points.map((p) => (
                      <li key={p} className="flex gap-2.5 text-sm">
                        <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[#15803d]" />
                        {p}
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

function Collections() {
  const points = [
    { title: "অটো ইনভয়েস, আনুপাতিক হিসাব সহ", body: "মাসের ১৬ তারিখে উঠলে ১৬/৩১ দিনের ভাড়া। হিসাব নির্ভুল, পয়সা পর্যন্ত।" },
    { title: "আংশিক ও অগ্রিম পেমেন্ট", body: "অর্ধেক দিলে বাকিটা বকেয়া থাকে, বেশি দিলে পরের মাসে সমন্বয়।" },
    { title: "bKash/Nagad ট্রানজেকশন আইডি", body: "একই আইডি দুবার এলে সতর্কতা; ভুল রেকর্ড বাতিল করলে পুরো উল্টো হিসাব।" },
  ];
  return (
    <section className="bg-[#f3f7f6] py-24">
      <div className="mx-auto grid max-w-7xl items-center gap-16 px-4 sm:px-6 lg:grid-cols-2 lg:px-8">
        <Reveal animation="fade-right" className="relative">
          <div className="relative aspect-[5/4] overflow-hidden rounded-[2rem] shadow-2xl shadow-[#114f4d]/20">
            <Image src={unsplash(IMG.bills, 1100)} alt="বিল ও হিসাবের কাগজ" fill sizes="(min-width: 1024px) 45vw, 90vw" className="object-cover" />
          </div>
          <div className="animate-float-slow absolute -right-4 -bottom-8 w-64 rounded-2xl bg-white p-5 shadow-2xl ring-1 ring-black/5 sm:-right-10">
            <p className="text-xs text-muted-foreground">রিসিট #RC-2026-000148</p>
            <Money value="20500.00" className="mt-1 block font-brand text-2xl font-bold text-[#114f4d]" />
            <div className="mt-3 flex items-center justify-between text-xs">
              <span className="rounded-full bg-[#e2136e]/10 px-2.5 py-1 font-semibold text-[#b40e57]">bKash</span>
              <span className="text-muted-foreground">TRX: 9K7D2M…</span>
            </div>
          </div>
        </Reveal>
        <div>
          <SectionHeading align="left" eyebrow="আদায়" title="টাকা কোথা থেকে এলো, কোথায় গেল: সব পরিষ্কার" description="প্রতিটি টাকা কোন ইনভয়েসে গেল, তার রেকর্ড থাকে। ইস্যু হওয়া ইনভয়েস কেউ চুপচাপ বদলাতে পারে না।" />
          <ul className="mt-10 space-y-6">
            {points.map((p, i) => (
              <Reveal as="li" key={p.title} delay={i * 120} className="flex gap-4">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#114f4d] font-brand font-bold text-white">{["১", "২", "৩"][i]}</span>
                <div>
                  <h3 className="font-semibold text-[#0f1f1e]">{p.title}</h3>
                  <p className="mt-1 leading-relaxed text-muted-foreground">{p.body}</p>
                </div>
              </Reveal>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

function Stats() {
  return (
    <section className="relative overflow-hidden bg-[#114f4d] py-20 text-white">
      <Image src={unsplash(IMG.cityTowers, 1800)} alt="" fill sizes="100vw" className="object-cover opacity-10" />
      <div className="relative mx-auto grid max-w-7xl gap-10 px-4 sm:px-6 md:grid-cols-4 lg:px-8">
        {STATS.map((s, i) => (
          <Reveal key={s.label} delay={i * 120} className="text-center">
            <p className="font-brand text-5xl font-extrabold text-[#f2bb6b] sm:text-6xl">
              <CountUp to={s.value} suffix={s.suffix} />
            </p>
            <p className="mt-2 text-white/80">{s.label}</p>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

function Security() {
  return (
    <section className="py-24">
      <div className="mx-auto grid max-w-7xl items-center gap-16 px-4 sm:px-6 lg:grid-cols-[1fr_1.1fr] lg:px-8">
        <div>
          <SectionHeading align="left" eyebrow="নিরাপত্তা" title="আপনার ডাটা শুধুই আপনার" description="ব্যাংকের মতো সতর্কতায় তৈরি। কেউ ভুল করলেও এক ক্লায়েন্টের তথ্য আরেকজনের কাছে যায় না।" />
          <Reveal delay={200}>
            <Link href="/features#security" className="mt-8 inline-flex items-center gap-1.5 font-semibold text-primary hover:underline">
              নিরাপত্তা নিয়ে বিস্তারিত <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </Reveal>
        </div>
        <div className="grid gap-4">
          {SECURITY.map(({ icon: Icon, title, body }, i) => (
            <Reveal key={title} animation="fade-left" delay={i * 120}>
              <div className="flex gap-5 rounded-2xl border border-border bg-white p-6 shadow-sm transition hover:shadow-lg">
                <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-secondary text-primary">
                  <Icon aria-hidden="true" className="size-6" />
                </span>
                <div>
                  <h3 className="font-semibold text-[#0f1f1e]">{title}</h3>
                  <p className="mt-1 leading-relaxed text-muted-foreground">{body}</p>
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

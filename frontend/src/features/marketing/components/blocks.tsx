import { ArrowRight, CalendarCheck } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Reveal } from "./reveal";

/** সেকশনের উপরের ছোট লেবেল + শিরোনাম + বর্ণনা */
export function SectionHeading({ eyebrow, title, description, align = "center", className }: { eyebrow?: string; title: ReactNode; description?: ReactNode; align?: "center" | "left"; className?: string }) {
  return (
    <div className={cn("max-w-2xl", align === "center" && "mx-auto text-center", className)}>
      {eyebrow && (
        <Reveal>
          <p className={cn("inline-flex items-center gap-2 rounded-full bg-secondary px-3 py-1 text-sm font-semibold text-primary", align === "center" && "mx-auto")}>
            <span aria-hidden="true" className="size-1.5 rounded-full bg-accent" />
            {eyebrow}
          </p>
        </Reveal>
      )}
      <Reveal delay={80}>
        <h2 className="mt-4 font-brand text-3xl leading-tight font-bold text-[#0f1f1e] sm:text-4xl lg:text-[2.75rem]">{title}</h2>
      </Reveal>
      {description && (
        <Reveal delay={160}>
          <p className="mt-4 text-lg leading-relaxed text-muted-foreground">{description}</p>
        </Reveal>
      )}
    </div>
  );
}

/** পেজের শুরুর ব্যানার (হোম ছাড়া অন্য পেজে) */
export function PageHero({ eyebrow, title, description, children }: { eyebrow: string; title: ReactNode; description: ReactNode; children?: ReactNode }) {
  return (
    <section className="relative overflow-hidden bg-gradient-to-b from-[#e9f4f2] to-background pt-36 pb-20">
      <div aria-hidden="true" className="animate-blob pointer-events-none absolute -top-24 -left-24 size-96 rounded-full bg-[#4fc3b8]/20 blur-3xl" />
      <div aria-hidden="true" className="animate-blob pointer-events-none absolute top-10 -right-24 size-96 rounded-full bg-[#e6a34b]/20 blur-3xl [animation-delay:-6s]" />
      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeading eyebrow={eyebrow} title={title} description={description} />
        {children}
      </div>
    </section>
  );
}

/** শেষের বড় আহ্বান: teal ব্যান্ড */
export function CtaBand() {
  return (
    <section className="px-4 py-20 sm:px-6 lg:px-8">
      <Reveal animation="zoom-in" className="relative mx-auto max-w-6xl overflow-hidden rounded-[2rem] bg-[#114f4d] px-6 py-16 text-center text-white shadow-2xl shadow-[#114f4d]/30 sm:px-12">
        <div aria-hidden="true" className="animate-blob pointer-events-none absolute -top-20 -left-20 size-80 rounded-full bg-[#4fc3b8]/25 blur-3xl" />
        <div aria-hidden="true" className="animate-blob pointer-events-none absolute -right-16 -bottom-24 size-80 rounded-full bg-[#e6a34b]/25 blur-3xl [animation-delay:-8s]" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_1px_1px,rgb(255_255_255/0.08)_1px,transparent_0)] [background-size:22px_22px]" />
        <div className="relative">
          <h2 className="font-brand text-3xl leading-tight font-bold sm:text-5xl">
            খাতা-কলম রাখুন, <span className="text-shimmer">ভাড়ার হিসাব</span> দিন আমাদের
          </h2>
          <p className="mx-auto mt-5 max-w-2xl text-lg text-white/80">১২ মাস পুরোপুরি ফ্রি। কোনো কার্ড লাগবে না, সেটআপে লাগবে কয়েক মিনিট।</p>
          <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              href="/contact?topic=trial"
              className="group animate-pulse-ring inline-flex items-center gap-2 rounded-full bg-[#e6a34b] px-7 py-3.5 text-base font-bold text-[#0b3b39] transition hover:-translate-y-0.5 hover:bg-[#f2bb6b]"
            >
              ফ্রি ট্রায়াল শুরু করুন
              <ArrowRight aria-hidden="true" className="size-5 transition-transform group-hover:translate-x-1" />
            </Link>
            <Link href="/contact?topic=demo" className="inline-flex items-center gap-2 rounded-full border border-white/30 px-7 py-3.5 text-base font-semibold text-white transition hover:bg-white/10">
              <CalendarCheck aria-hidden="true" className="size-5" />
              লাইভ ডেমো দেখুন
            </Link>
          </div>
        </div>
      </Reveal>
    </section>
  );
}

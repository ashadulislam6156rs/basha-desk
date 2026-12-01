import { Check, Minus, Sparkles } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { COMPARISON, FAQS, PLANS } from "../content";
import { Reveal } from "./reveal";

const bn = (n: number) => new Intl.NumberFormat("bn-BD").format(n);

export function PricingCards() {
  return (
    <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-4">
      {PLANS.map((plan, i) => (
        <Reveal key={plan.code} delay={i * 100} className="h-full">
          <div
            className={cn(
              "relative flex h-full flex-col rounded-3xl border bg-white p-7 transition duration-300 hover:-translate-y-1.5",
              plan.highlight ? "border-[#114f4d] shadow-2xl shadow-[#114f4d]/20 ring-2 ring-[#114f4d]" : "border-border shadow-sm hover:shadow-xl",
            )}
          >
            {plan.highlight && (
              <span className="absolute -top-3.5 left-1/2 inline-flex -translate-x-1/2 items-center gap-1 rounded-full bg-[#e6a34b] px-3 py-1 text-xs font-bold text-[#0b3b39]">
                <Sparkles aria-hidden="true" className="size-3.5" /> সবচেয়ে জনপ্রিয়
              </span>
            )}
            <h3 className="font-brand text-2xl font-bold text-[#0f1f1e]">{plan.name}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{plan.tagline}</p>
            <div className="mt-6 flex items-end gap-1">
              {plan.price === null ? (
                <span className="font-brand text-3xl font-bold text-primary">আলোচনা সাপেক্ষে</span>
              ) : (
                <>
                  <span className="font-brand text-4xl font-bold text-primary">৳ {bn(plan.price)}</span>
                  <span className="mb-1.5 text-sm text-muted-foreground">/ মাস</span>
                </>
              )}
            </div>
            <p className="mt-2 text-xs font-semibold text-[#9a5b0b]">{plan.price === null ? "আপনার চাহিদা অনুযায়ী" : "প্রথম ১২ মাস ফ্রি"}</p>

            <ul className="mt-6 space-y-2.5 border-t border-border pt-6 text-sm">
              {[...plan.limits, ...plan.extras].map((item) => (
                <li key={item} className="flex gap-2.5">
                  <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[#15803d]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <Link
              href={`/contact?topic=${plan.price === null ? "enterprise" : "trial"}&plan=${plan.code}`}
              className={cn(
                "mt-8 rounded-full px-5 py-3 text-center font-semibold transition",
                plan.highlight ? "bg-[#114f4d] text-white hover:bg-[#0b3b39]" : "border border-[#114f4d]/30 text-[#114f4d] hover:bg-secondary",
              )}
            >
              {plan.price === null ? "যোগাযোগ করুন" : "ফ্রি শুরু করুন"}
            </Link>
          </div>
        </Reveal>
      ))}
    </div>
  );
}

export function ComparisonTable() {
  return (
    <Reveal className="overflow-x-auto rounded-3xl border border-border bg-white shadow-sm">
      <table className="w-full min-w-[640px] text-sm">
        <caption className="sr-only">প্যাকেজের তুলনা</caption>
        <thead>
          <tr className="bg-[#f3f7f6]">
            <th scope="col" className="px-5 py-4 text-left font-semibold">সুবিধা</th>
            {PLANS.map((p) => (
              <th key={p.code} scope="col" className={cn("px-5 py-4 text-center font-brand text-base font-bold", p.highlight && "text-primary")}>
                {p.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {COMPARISON.map((row) => (
            <tr key={row.label} className="transition-colors hover:bg-[#f7faf9]">
              <th scope="row" className="px-5 py-3.5 text-left font-medium">{row.label}</th>
              {row.values.map((v, i) => (
                <td key={i} className="px-5 py-3.5 text-center">
                  {v === true ? (
                    <Check aria-label="আছে" className="mx-auto size-5 text-[#15803d]" />
                  ) : v === false ? (
                    <Minus aria-label="নেই" className="mx-auto size-5 text-muted-foreground/50" />
                  ) : (
                    v
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </Reveal>
  );
}

/** প্রশ্ন-উত্তর: native <details> (JS ছাড়াই কাজ করে, কীবোর্ড-বান্ধব) */
export function Faq({ items = FAQS }: { items?: { q: string; a: string }[] }) {
  return (
    <div className="mx-auto max-w-3xl space-y-3">
      {items.map((f, i) => (
        <Reveal key={f.q} delay={i * 60}>
          <details className="group rounded-2xl border border-border bg-white px-6 py-5 shadow-sm transition open:shadow-md [&_summary::-webkit-details-marker]:hidden">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-left font-semibold text-[#0f1f1e]">
              {f.q}
              <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-secondary text-lg text-primary transition-transform duration-300 group-open:rotate-45">
                +
              </span>
            </summary>
            <p className="mt-3 leading-relaxed text-muted-foreground">{f.a}</p>
          </details>
        </Reveal>
      ))}
    </div>
  );
}

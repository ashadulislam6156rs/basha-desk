"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, Send } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PLANS } from "../content";
import { useMarketingSettings } from "./marketing-settings-provider";

const TOPICS = {
  trial: "ফ্রি ট্রায়াল শুরু করতে চাই",
  demo: "লাইভ ডেমো দেখতে চাই",
  enterprise: "এন্টারপ্রাইজ প্যাকেজ নিয়ে কথা বলতে চাই",
  other: "অন্য কিছু জানতে চাই",
} as const;
type Topic = keyof typeof TOPICS;

const schema = z.object({
  name: z.string().trim().min(2, "নাম লিখুন"),
  phone: z
    .string()
    .trim()
    .regex(/^(\+?88)?0?1[3-9]\d{8}$/, "সঠিক মোবাইল নম্বর দিন (যেমন 01712345678)"),
  email: z.union([z.literal(""), z.string().trim().email("সঠিক ইমেইল দিন")]),
  topic: z.enum(Object.keys(TOPICS) as [Topic, ...Topic[]]),
  plan: z.string().optional(),
  units: z.string().optional(),
  message: z.string().trim().max(1000).optional(),
});
type Values = z.infer<typeof schema>;

/**
 * ⚠ এখনো backend এ "যোগাযোগ/লিড" endpoint নেই। তাই submit করলে ব্যবহারকারীর ইমেইল অ্যাপে
 *   সব তথ্যসহ মেইল খোলে (মিথ্যা "পাঠানো হয়েছে" দেখানো হয় না)। Endpoint হলে onSubmit এ POST করুন।
 */
export function ContactForm() {
  const settings = useMarketingSettings();
  const [opened, setOpened] = useState(false);
  const [emailUnavailable, setEmailUnavailable] = useState(false);
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", phone: "", email: "", topic: "trial", plan: "PRO", units: "", message: "" },
  });
  const err = form.formState.errors;

  // ?topic=demo&plan=BUSINESS থেকে আগে বেছে রাখা। useSearchParams নয়: তাহলে prerender এ ফর্ম বাদ পড়ত।
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const t = q.get("topic");
    if (t && t in TOPICS) form.setValue("topic", t as Topic);
    const plan = q.get("plan");
    if (plan && PLANS.some((p) => p.code === plan)) form.setValue("plan", plan);
  }, [form]);

  function onSubmit(v: Values) {
    const plan = PLANS.find((p) => p.code === v.plan)?.name ?? v.plan;
    const body = [
      `নাম: ${v.name}`,
      `মোবাইল: ${v.phone}`,
      v.email && `ইমেইল: ${v.email}`,
      `বিষয়: ${TOPICS[v.topic]}`,
      plan && `প্যাকেজ: ${plan}`,
      v.units && `ইউনিট সংখ্যা: ${v.units}`,
      v.message && `\n${v.message}`,
    ]
      .filter(Boolean)
      .join("\n");
    if (!settings.contactEmail) { setEmailUnavailable(true); return; }
    setEmailUnavailable(false);
    window.location.assign(`mailto:${settings.contactEmail}?subject=${encodeURIComponent(`${settings.siteName}: ${TOPICS[v.topic]}`)}&body=${encodeURIComponent(body)}`);
    setOpened(true);
  }

  const field = "h-12 rounded-xl bg-white";
  return (
    <form noValidate onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="c-name">আপনার নাম *</Label>
          <Input id="c-name" autoComplete="name" className={field} aria-invalid={!!err.name} {...form.register("name")} />
          {err.name && <p className="text-sm text-destructive">{err.name.message}</p>}
        </div>
        <div className="space-y-2">
          <Label htmlFor="c-phone">মোবাইল নম্বর *</Label>
          <Input id="c-phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="01XXXXXXXXX" className={field} aria-invalid={!!err.phone} {...form.register("phone")} />
          {err.phone && <p className="text-sm text-destructive">{err.phone.message}</p>}
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="c-email">ইমেইল (ঐচ্ছিক)</Label>
        <Input id="c-email" type="email" autoComplete="email" className={field} aria-invalid={!!err.email} {...form.register("email")} />
        {err.email && <p className="text-sm text-destructive">{err.email.message}</p>}
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">কী জানতে চান?</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {(Object.keys(TOPICS) as Topic[]).map((t) => (
            <label
              key={t}
              className="flex cursor-pointer items-center gap-3 rounded-xl border border-border bg-white px-4 py-3 text-sm transition hover:border-primary/40 has-[:checked]:border-primary has-[:checked]:ring-2 has-[:checked]:ring-primary/20"
            >
              <input type="radio" value={t} className="accent-[#114f4d]" {...form.register("topic")} />
              {TOPICS[t]}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="c-plan">আগ্রহী প্যাকেজ</Label>
          <select id="c-plan" className="h-12 w-full rounded-xl border border-input bg-white px-3 text-sm" {...form.register("plan")}>
            {PLANS.map((p) => (
              <option key={p.code} value={p.code}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="c-units">মোট ফ্ল্যাট/দোকান (আনুমানিক)</Label>
          <Input id="c-units" inputMode="numeric" placeholder="যেমন ২৫" className={field} {...form.register("units")} />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="c-msg">বার্তা</Label>
        <textarea
          id="c-msg"
          rows={4}
          className="w-full rounded-xl border border-input bg-white px-3 py-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          {...form.register("message")}
        />
      </div>

      <button
        type="submit"
        className="group inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#114f4d] px-7 py-3.5 font-semibold text-white shadow-lg shadow-[#114f4d]/25 transition hover:-translate-y-0.5 hover:bg-[#0b3b39] sm:w-auto"
      >
        পাঠান
        <Send aria-hidden="true" className="size-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
      </button>

      {opened && (
        <p role="status" className="flex items-start gap-2 rounded-xl bg-status-success-bg px-4 py-3 text-sm text-status-success-fg">
          <CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          আপনার ইমেইল অ্যাপে মেইল তৈরি হয়েছে, সেখান থেকে পাঠিয়ে দিন। না খুললে {settings.contactEmail ? <>সরাসরি {settings.contactEmail} এ লিখুন</> : null}{settings.contactEmail && settings.contactPhone ? " বা " : ""}{settings.contactPhone ? <> {settings.contactPhone} এ কল করুন</> : null}।
        </p>
      )}
      {emailUnavailable && <p role="alert" className="text-sm text-status-warning-fg">Contact email সেট করা নেই। অনুগ্রহ করে সরাসরি {settings.contactPhone || "আমাদের support channel"} দিয়ে যোগাযোগ করুন।</p>}
    </form>
  );
}

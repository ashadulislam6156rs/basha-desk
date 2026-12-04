import { Clock, Mail, MapPin, Phone } from "lucide-react";
import Image from "next/image";
import { PageHero } from "@/features/marketing/components/blocks";
import { ContactForm } from "@/features/marketing/components/contact-form";
import { Reveal } from "@/features/marketing/components/reveal";
import { fetchPublicWebsiteSettingsServer } from "@/features/marketing/api/website-content.api";
import { IMG, unsplash } from "@/features/marketing/content";

export const metadata = {
  title: "যোগাযোগ",
  description: "ফ্রি ট্রায়াল, লাইভ ডেমো বা যেকোনো প্রশ্নে Basha Desk এর সাথে যোগাযোগ করুন।",
};

export default async function ContactPage() {
  const settings = await fetchPublicWebsiteSettingsServer();
  const channels = [
    settings.contactPhone ? { icon: Phone, label: "ফোন", value: settings.contactPhone } : null,
    settings.contactEmail ? { icon: Mail, label: "ইমেইল", value: settings.contactEmail } : null,
    settings.contactAddress ? { icon: MapPin, label: "ঠিকানা", value: settings.contactAddress } : null,
    settings.contactHours ? { icon: Clock, label: "সময়", value: settings.contactHours } : null,
  ].filter((channel) => channel !== null);
  return (
    <>
      <PageHero eyebrow="যোগাযোগ" title="চলুন কথা বলি" description="ফ্রি ট্রায়াল শুরু করতে, লাইভ ডেমো দেখতে বা যেকোনো প্রশ্নে লিখুন। আমরা এক কর্মদিবসের মধ্যে যোগাযোগ করবো।" />

      <section className="pb-24">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 sm:px-6 lg:grid-cols-[1fr_1.4fr] lg:px-8">
          <Reveal animation="fade-right" className="space-y-6">
            <div className="relative overflow-hidden rounded-3xl bg-[#114f4d] p-8 text-white shadow-xl">
              <Image src={unsplash(IMG.interior, 900)} alt="" fill sizes="(min-width: 1024px) 35vw, 90vw" className="object-cover opacity-15" />
              <div className="relative">
                <h2 className="font-brand text-2xl font-bold">সরাসরি যোগাযোগ</h2>
                <ul className="mt-6 space-y-5">
                  {channels.map(({ icon: Icon, label, value }) => (
                    <li key={label} className="flex items-start gap-4">
                      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-white/10 ring-1 ring-white/20">
                        <Icon aria-hidden="true" className="size-5 text-[#f2bb6b]" />
                      </span>
                      <div>
                        <p className="text-sm text-white/60">{label}</p>
                        <p className="font-semibold">{value}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <div className="rounded-3xl border border-[#e6a34b]/40 bg-[#fdf3e3] p-6">
              <p className="font-semibold text-[#9a5b0b]">লাইভ ডেমোতে কী দেখবেন?</p>
              <p className="mt-2 text-sm leading-relaxed text-[#4a5f5d]">৩০ মিনিটে আপনার বাড়ির মতো একটা নমুনা সাজিয়ে দেখাবো: ইউনিট যোগ, চুক্তি চালু, মাসিক ইনভয়েস আর আদায়।</p>
            </div>
          </Reveal>

          <Reveal animation="fade-left" className="rounded-3xl border border-border bg-[#f7faf9] p-6 shadow-sm sm:p-10">
            <h2 className="font-brand text-2xl font-bold text-[#0f1f1e]">আমাদের লিখুন</h2>
            <p className="mt-1 text-muted-foreground">* চিহ্নিত ঘরগুলো পূরণ করুন</p>
            <div className="mt-8">
              <ContactForm />
            </div>
          </Reveal>
        </div>
      </section>
    </>
  );
}

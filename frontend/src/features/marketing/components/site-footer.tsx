import { Clock3, Link2, Mail, MapPin, Phone } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { CurrentYear } from "@/components/server/current-year";
import type { WebsiteSettings } from "../api/website-content.api";

const COLUMNS = [
  {
    title: "প্রোডাক্ট",
    links: [
      { label: "ফিচার", href: "/features" },
      { label: "মূল্য", href: "/pricing" },
      { label: "কীভাবে কাজ করে", href: "/#how-it-works" },
      { label: "নিরাপত্তা", href: "/features#security" },
    ],
  },
  {
    title: "কোম্পানি",
    links: [
      { label: "আমাদের সম্পর্কে", href: "/about" },
      { label: "যোগাযোগ", href: "/contact" },
      { label: "ব্লগ", href: "/blog" },
      { label: "ডেমো বুক করুন", href: "/contact?topic=demo" },
    ],
  },
  {
    title: "সাহায্য",
    links: [
      { label: "প্রশ্ন ও উত্তর", href: "/pricing#faq" },
      { label: "Workspace এ লগইন", href: "/login" },
    ],
  },
];

export function SiteFooter({ settings }: { settings: WebsiteSettings }) {
  const socials = [[settings.facebookUrl, "Facebook"], [settings.instagramUrl, "Instagram"], [settings.linkedinUrl, "LinkedIn"], [settings.youtubeUrl, "YouTube"]] as const;
  return (
    <footer className="relative overflow-hidden bg-[#0b2e2c] text-white/80">
      <div aria-hidden="true" className="pointer-events-none absolute -top-40 -right-40 size-[28rem] rounded-full bg-[#e6a34b]/10 blur-3xl" />
      <div className="relative mx-auto max-w-7xl px-4 pt-16 pb-8 sm:px-6 lg:px-8">
        <div className="grid gap-12 lg:grid-cols-[1.4fr_2fr]">
          <div>
            {/* Transparent logo is rendered white on the dark footer. */}
            <Link href="/" aria-label={`${settings.siteName} হোম`} className="inline-flex items-center">
              <Image src={settings.footerLogoUrl === "/assets/logos/basha-desk-logo.png" ? "/assets/logos/basha-desk-logo-transparent.png" : settings.footerLogoUrl || settings.logoUrl || "/assets/logos/basha-desk-logo-transparent.png"} alt={settings.siteName} width={1530} height={476} unoptimized className="h-auto w-40 brightness-0 invert" />
            </Link>
            <p className="mt-5 max-w-sm leading-relaxed text-white/70">{settings.tagline || "বাসা ও ভাড়ার সহজ হিসাব। বাংলাদেশের বাড়িওয়ালা ও প্রপার্টি কোম্পানির জন্য তৈরি, পুরোপুরি বাংলায়।"}</p>
            <ul className="mt-6 space-y-3 text-sm">
              {settings.contactPhone ? <li className="flex items-center gap-3">
                <Phone aria-hidden="true" className="size-4 text-[#f2bb6b]" /> <a href={`tel:${settings.contactPhone.replace(/[^\d+]/g, "")}`} className="hover:underline">{settings.contactPhone}</a>
              </li>
              : null}
              {settings.contactEmail ? <li className="flex items-center gap-3">
                <Mail aria-hidden="true" className="size-4 text-[#f2bb6b]" /> <a href={`mailto:${settings.contactEmail}`} className="hover:underline">{settings.contactEmail}</a>
              </li>
              : null}
              {settings.contactAddress ? <li className="flex items-center gap-3"><MapPin aria-hidden="true" className="size-4 text-[#f2bb6b]" /> {settings.contactAddress}</li> : null}
              {settings.contactHours ? <li className="flex items-center gap-3"><Clock3 aria-hidden="true" className="size-4 text-[#f2bb6b]" /> {settings.contactHours}</li> : null}
            </ul>
            <div className="mt-5 flex flex-wrap gap-2">{socials.filter(([href]) => href).map(([href, label]) => <a key={label} href={href!} target="_blank" rel="noopener noreferrer" aria-label={label} className="inline-flex h-9 items-center gap-2 rounded-full border border-white/20 px-3 text-xs hover:bg-white/10"><Link2 className="size-3.5" />{label}</a>)}</div>
          </div>
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
            {COLUMNS.map((col) => (
              <div key={col.title}>
                <h3 className="font-semibold text-white">{col.title}</h3>
                <ul className="mt-4 space-y-3 text-sm">
                  {col.links.map((l) => (
                    <li key={l.href}>
                      <Link href={l.href} className="text-white/70 transition-colors hover:text-[#f2bb6b]">
                        {l.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
        <div className="mt-14 flex flex-col gap-3 border-t border-white/10 pt-6 text-xs text-white/50 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © <CurrentYear /> {settings.siteName} · সর্বস্বত্ব সংরক্ষিত
          </p>
          <p>
            ছবি:{" "}
            <a href="https://unsplash.com" target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">
              Unsplash
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}

import { Mail, MapPin, Phone } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { CurrentYear } from "@/components/server/current-year";
import { CONTACT } from "../content";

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

export function SiteFooter() {
  return (
    <footer className="relative overflow-hidden bg-[#0b2e2c] text-white/80">
      <div aria-hidden="true" className="pointer-events-none absolute -top-40 -right-40 size-[28rem] rounded-full bg-[#e6a34b]/10 blur-3xl" />
      <div className="relative mx-auto max-w-7xl px-4 pt-16 pb-8 sm:px-6 lg:px-8">
        <div className="grid gap-12 lg:grid-cols-[1.4fr_2fr]">
          <div>
            {/* Brand নিয়ম: গাঢ় ব্যাকগ্রাউন্ডে লোগো সাদা চিপে */}
            <Link href="/" className="inline-block rounded-2xl bg-white px-4 py-2">
              <Image src="/assets/logos/basha-desk-logo.png" alt="Basha Desk" width={1774} height={887} className="h-auto w-40" />
            </Link>
            <p className="mt-5 max-w-sm leading-relaxed text-white/70">বাসা ও ভাড়ার সহজ হিসাব। বাংলাদেশের বাড়িওয়ালা ও প্রপার্টি কোম্পানির জন্য তৈরি, পুরোপুরি বাংলায়।</p>
            <ul className="mt-6 space-y-3 text-sm">
              <li className="flex items-center gap-3">
                <Phone aria-hidden="true" className="size-4 text-[#f2bb6b]" /> {CONTACT.phone}
              </li>
              <li className="flex items-center gap-3">
                <Mail aria-hidden="true" className="size-4 text-[#f2bb6b]" /> {CONTACT.email}
              </li>
              <li className="flex items-center gap-3">
                <MapPin aria-hidden="true" className="size-4 text-[#f2bb6b]" /> {CONTACT.address}
              </li>
            </ul>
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
            © <CurrentYear /> Basha Desk · সর্বস্বত্ব সংরক্ষিত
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

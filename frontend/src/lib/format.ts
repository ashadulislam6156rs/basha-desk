// সংখ্যা, টাকা ও তারিখ ফরম্যাট (UI Spec §3.3)।
// - Intl.NumberFormat ব্যবহার, হাতে ফরম্যাট নয়। ভারতীয় গ্রুপিং (১,২৫,০০০), দশমিক সবসময় ২ ঘর।
// - টাকা API থেকে string decimal ("12500.00") আসে; Intl কে string ই দেওয়া হয় (Intl.NumberFormat v3),
//   তাই float এ রূপান্তরের নির্ভুলতা হারানোর ঝুঁকি নেই।
// - তারিখ API তে "YYYY-MM-DD" বা ISO; DATE কলাম UTC মধ্যরাত, তাই তারিখ UTC তে দেখানো হয়।
export type AppLocale = "bn" | "en";

const numberLocale = (locale: AppLocale) => (locale === "bn" ? "bn-BD" : "en-IN");

const moneyFormatters = new Map<AppLocale, Intl.NumberFormat>();
function moneyFormatter(locale: AppLocale) {
  let f = moneyFormatters.get(locale);
  if (!f) {
    f = new Intl.NumberFormat(numberLocale(locale), { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    moneyFormatters.set(locale, f);
  }
  return f;
}

type MoneyValue = string | number | null | undefined;

/** "৳ ১,২৫,০০০.০০" / "৳ 1,25,000.00"। ঋণাত্মক: "-৳ ৫০০.০০"। */
export function formatMoney(value: MoneyValue, locale: AppLocale = "bn") {
  if (value === null || value === undefined || value === "") return "—";
  const raw = typeof value === "number" ? value : value.trim();
  const negative = typeof raw === "number" ? raw < 0 : raw.startsWith("-");
  const abs = typeof raw === "number" ? Math.abs(raw) : raw.replace(/^-/, "");
  // string যায় হুবহু (Intl.StringNumericLiteral); শুধু অবৈধ হলে "—"
  if (typeof abs === "string" && !/^\d+(\.\d+)?$/.test(abs)) return "—";
  const text = moneyFormatter(locale).format(abs as Intl.StringNumericLiteral);
  return `${negative ? "-" : ""}৳ ${text}`;
}

/** পূর্ণসংখ্যা/গণনা: "১,২৫০" */
export function formatNumber(value: number | null | undefined, locale: AppLocale = "bn") {
  if (value === null || value === undefined) return "—";
  return new Intl.NumberFormat(numberLocale(locale)).format(value);
}

const toDate = (value: string | Date) => (value instanceof Date ? value : new Date(value.length === 10 ? `${value}T00:00:00Z` : value));

/** "২৭ অক্টোবর ২০২৬" */
export function formatDate(value: string | Date | null | undefined, locale: AppLocale = "bn") {
  if (!value) return "—";
  return new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(toDate(value));
}

/** "২৭/১০/২০২৬" */
export function formatDateShort(value: string | Date | null | undefined, locale: AppLocale = "bn") {
  if (!value) return "—";
  return new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-GB", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" }).format(toDate(value));
}

/** তারিখ-সময় (audit ইত্যাদি), Asia/Dhaka, ১২ ঘণ্টা */
export function formatDateTime(value: string | Date | null | undefined, locale: AppLocale = "bn", timeZone = "Asia/Dhaka") {
  if (!value) return "—";
  return new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone,
  }).format(toDate(value));
}

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";

/** বাংলা অঙ্ক → ইংরেজি (ইনপুট normalize: "১২৫০০.৫০" → "12500.50") */
export function toLatinDigits(value: string) {
  return value.replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));
}

/** মাস "2026-12" → "ডিসেম্বর ২০২৬" */
export function formatMonth(value: string, locale: AppLocale = "bn") {
  return new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${value}-01T00:00:00Z`));
}

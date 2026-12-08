// অফারের ছাড় হিসাব — বিশুদ্ধ ফাংশন (DB নেই), তাই সহজে টেস্ট করা যায়।
// ইনভয়েসে একাধিক মাস থাকতে পারে (months), তাই ছাড় "কয়টি মাসে" প্রযোজ্য সেটাও হিসাব হয়।
export type OfferTerms = {
  type: "PERCENT" | "FIXED";
  value: number;
  duration: "ONCE" | "MONTHS" | "FOREVER";
  durationMonths: number | null;
};

export type DiscountResult = { discount: number; discountMonths: number };

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/**
 * ONCE    : ইনভয়েসের সব মাস ছাড়ের আওতায় (PERCENT) / একবার মোট FIXED টাকা
 * MONTHS  : গ্রাহকের প্রথম N মাসের মধ্যে যে মাসগুলো বাকি (monthsUsed বাদে)
 * FOREVER : ইনভয়েসের সব মাস
 * FIXED   : ONCE এ ইনভয়েসে একবার; MONTHS/FOREVER এ প্রতি ছাড়যোগ্য মাসে value
 * ছাড় কখনও subtotal ছাড়ায় না।
 */
export function computeDiscount(terms: OfferTerms, subtotal: number, months: number, monthsUsed: number): DiscountResult {
  if (subtotal <= 0 || months <= 0) return { discount: 0, discountMonths: 0 };
  let eligibleMonths = months;
  if (terms.duration === "MONTHS") eligibleMonths = Math.max(0, Math.min(months, (terms.durationMonths ?? 0) - monthsUsed));
  if (terms.duration === "ONCE") eligibleMonths = monthsUsed > 0 ? 0 : months;
  if (eligibleMonths === 0) return { discount: 0, discountMonths: 0 };

  const perMonth = subtotal / months;
  let discount = terms.type === "PERCENT"
    ? perMonth * eligibleMonths * (terms.value / 100)
    : terms.duration === "ONCE" ? terms.value : terms.value * eligibleMonths;
  discount = round2(Math.min(discount, perMonth * eligibleMonths, subtotal));
  return { discount, discountMonths: eligibleMonths };
}

/** রিডিমপশন শেষ হয়ে গেল কি না (আর ছাড় পাবে না) */
export function isExhausted(terms: Pick<OfferTerms, "duration" | "durationMonths">, monthsUsed: number) {
  if (terms.duration === "ONCE") return monthsUsed >= 1;
  if (terms.duration === "MONTHS") return monthsUsed >= (terms.durationMonths ?? 0);
  return false;
}

export const normalizeCode = (code: string) => code.trim().toUpperCase().replace(/\s+/g, "");

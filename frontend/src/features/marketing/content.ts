// Marketing site এর সব লেখা ও তথ্য এক জায়গায়।
// ⚠ দাম/লিমিট backend seed এর প্রাথমিক মান (Plan Q-04: দাম এখনো চূড়ান্ত নয়)। বদলালে এখানে ও seed দুই জায়গাতেই।
// ⚠ ফিচারের দাবি = যা সিস্টেমে আছে বা MVP তে আসছে; V2 (অনলাইন গেটওয়ে, ডিজিটাল সই) এখানে দাবি করা হয়নি।
import {
  BellRing,
  Building2,
  CalendarClock,
  FileSignature,
  KeyRound,
  Languages,
  LayoutDashboard,
  LockKeyhole,
  ReceiptText,
  ScrollText,
  ShieldCheck,
  Smartphone,
  UsersRound,
  Wallet,
  Wrench,
  type LucideIcon,
} from "lucide-react";

/** Unsplash ছবি (Unsplash License)। id গুলো যাচাই করা। */
export const IMG = {
  heroBuilding: "1545324418-cc1a3fa10c00",
  balconies: "1460317442991-0ec209397118",
  sunnyApartments: "1574362848149-11496d93a7c7",
  cityTowers: "1582407947304-fd86f028f716",
  interior: "1522708323590-d24dbb6b0267",
  livingRoom: "1554995207-c18c203602cb",
  houseKey: "1560518883-ce09059eeffa",
  bills: "1554224155-6726b3ff858f",
  cardPayment: "1563013544-824ae1b704d3",
  team: "1556761175-5973dc0f32e7",
  highFive: "1600880292203-757bb62b4baf",
  modernHouse: "1600585154340-be6161a56a0c",
  mall: "1519567241046-7f570eee3ce6",
} as const;

export const unsplash = (id: string, w = 1600) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=80`;

export const NAV = [
  { label: "ফিচার", href: "/features" },
  { label: "কীভাবে কাজ করে", href: "/#how-it-works" },
  { label: "মূল্য", href: "/pricing" },
  { label: "আমাদের সম্পর্কে", href: "/about" },
  { label: "ব্লগ", href: "/blog" },
  { label: "যোগাযোগ", href: "/contact" },
];

export type Feature = { icon: LucideIcon; title: string; body: string };

export const FEATURES: Feature[] = [
  { icon: Building2, title: "সম্পত্তি ও ইউনিট", body: "বাড়ি → বিল্ডিং → তলা → ফ্ল্যাট/দোকান/পার্কিং। কোনটা খালি, কোনটা ভাড়া দেওয়া, এক নজরে।" },
  { icon: UsersRound, title: "ভাড়াটিয়ার প্রোফাইল", body: "নাম, মোবাইল, NID (এনক্রিপ্টেড), জরুরি যোগাযোগ। একই নম্বর দুবার নয়।" },
  { icon: FileSignature, title: "চুক্তি ও ডিপোজিট", body: "শুরু-শেষ তারিখ, ভাড়া, সার্ভিস চার্জ, গ্যাস-পানি। ডিপোজিট জমা, ফেরত, সমন্বয়ের পুরো হিসাব।" },
  { icon: ReceiptText, title: "অটো মাসিক ইনভয়েস", body: "প্রতি মাসে নিজে থেকে ইনভয়েস। মাসের মাঝে উঠলে দিন হিসাবে আনুপাতিক ভাড়া।" },
  { icon: Wallet, title: "আদায় ও বকেয়া", body: "ক্যাশ, bKash, Nagad, Rocket, ব্যাংক। আংশিক বা অগ্রিম পেমেন্ট, বকেয়ার তালিকা।" },
  { icon: BellRing, title: "SMS রিমাইন্ডার", body: "ইনভয়েস হলে ও বকেয়া হলে ভাড়াটিয়ার মোবাইলে বাংলায় SMS।" },
  { icon: Wrench, title: "মেইনটেন্যান্স", body: "মেরামতের অনুরোধ, কার কাছে কাজ, কবে শেষ: সব ট্র্যাক করুন।" },
  { icon: LayoutDashboard, title: "রিপোর্ট ও ড্যাশবোর্ড", body: "মাসের আদায়, বকেয়া, খালি ইউনিট, আয়-ব্যয়। Excel ও PDF এ ডাউনলোড।" },
];

export const PILLARS: Feature[] = [
  { icon: Languages, title: "পুরোপুরি বাংলায়", body: "মেনু থেকে রিসিট, টাকা ও তারিখ বাংলা অঙ্কে (৳ ১,২৫,০০০.০০)।" },
  { icon: Smartphone, title: "মোবাইলেই সব", body: "কম্পিউটার না থাকলেও চলবে। ফোন থেকেই ভাড়া আদায় ও রিসিট।" },
  { icon: ShieldCheck, title: "আপনার ডাটা আলাদা ও নিরাপদ", body: "প্রতিটি ক্লায়েন্টের ডাটা আলাদা থাকে, NID এনক্রিপ্টেড, প্রতিটি পরিবর্তনের রেকর্ড।" },
];

export const STEPS = [
  { title: "Workspace খুলুন", body: "নিজের নামে আলাদা ঠিকানা, যেমন rahman.bashadesk.com। মিনিটেই তৈরি।", icon: KeyRound },
  { title: "সম্পত্তি ও ভাড়াটিয়া যোগ করুন", body: "হাতে লিখে বা Excel থেকে একসাথে ইমপোর্ট।", icon: Building2 },
  { title: "চুক্তি চালু করুন", body: "ভাড়া, চার্জ, ডিপোজিট ঠিক করুন; ইউনিট নিজে থেকেই 'ভাড়া দেওয়া' হয়ে যায়।", icon: ScrollText },
  { title: "বাকিটা Basha Desk এর", body: "প্রতি মাসে ইনভয়েস, SMS, বকেয়ার হিসাব: আপনি শুধু আদায় রেকর্ড করবেন।", icon: CalendarClock },
];

export const USE_CASES = [
  {
    title: "বাড়িওয়ালা",
    body: "এক-দুটো বাড়ি, ১০-৩০টা ফ্ল্যাট। খাতা-কলম আর মনে রাখার ঝামেলা শেষ।",
    image: IMG.sunnyApartments,
    points: ["মাসিক ভাড়া নিজে থেকে হিসাব", "কে কত বাকি এক ক্লিকে", "পরিবারের কাউকে শুধু দেখার অনুমতি"],
  },
  {
    title: "প্রপার্টি কোম্পানি",
    body: "অনেক বিল্ডিং, ম্যানেজার, হিসাবরক্ষক। প্রত্যেকে শুধু নিজের অংশ দেখবেন।",
    image: IMG.cityTowers,
    points: ["Manager শুধু নির্ধারিত বিল্ডিং দেখেন", "হিসাবরক্ষকের জন্য আলাদা role", "নিজের লোগো ও ডোমেইন (Business)"],
  },
  {
    title: "মার্কেট ও দোকান",
    body: "শপিং কমপ্লেক্স, দোকান, অফিস স্পেস। সার্ভিস চার্জ ও বিদ্যুৎ বিল সহ।",
    image: IMG.mall,
    points: ["দোকান, অফিস, পার্কিং আলাদা ধরন", "ত্রৈমাসিক/বার্ষিক চার্জ", "এক চুক্তিতে একাধিক দোকান"],
  },
];

export const STATS = [
  { value: 12, suffix: " মাস", label: "ফ্রি ট্রায়াল" },
  { value: 100, suffix: "%", label: "বাংলা ইন্টারফেস" },
  { value: 6, suffix: "টি", label: "পেমেন্ট মাধ্যম" },
  { value: 24, suffix: "/৭", label: "ক্লাউডে, যেকোনো জায়গা থেকে" },
];

export type Plan = {
  code: string;
  name: string;
  price: number | null;
  tagline: string;
  highlight?: boolean;
  limits: string[];
  extras: string[];
};

/** backend seed (prisma/seed.ts) এর PLANS অনুযায়ী */
export const PLANS: Plan[] = [
  {
    code: "STARTER",
    name: "স্টার্টার",
    price: 999,
    tagline: "ছোট বাড়িওয়ালার জন্য",
    limits: ["৩টি সম্পত্তি", "৬০টি ইউনিট", "৩ জন স্টাফ", "মাসে ২০০ SMS"],
    extras: ["অটো ইনভয়েস ও রিসিট", "Excel ইমপোর্ট", "মোবাইল অ্যাপ (PWA)"],
  },
  {
    code: "PRO",
    name: "প্রো",
    price: 2499,
    tagline: "বাড়ছে এমন পোর্টফোলিও",
    highlight: true,
    limits: ["১৫টি সম্পত্তি", "৩০০টি ইউনিট", "১০ জন স্টাফ", "মাসে ১,০০০ SMS"],
    extras: ["স্টার্টারের সব কিছু", "রোল ও প্রপার্টি-ভিত্তিক অনুমতি", "রিপোর্ট ও Excel/PDF এক্সপোর্ট"],
  },
  {
    code: "BUSINESS",
    name: "বিজনেস",
    price: 5999,
    tagline: "প্রপার্টি কোম্পানির জন্য",
    limits: ["সীমাহীন সম্পত্তি", "সীমাহীন ইউনিট", "সীমাহীন স্টাফ", "মাসে ৫,০০০ SMS"],
    extras: ["প্রো এর সব কিছু", "নিজের ডোমেইন ও ব্র্যান্ডিং", "AI সহকারী"],
  },
  {
    code: "ENTERPRISE",
    name: "এন্টারপ্রাইজ",
    price: null,
    tagline: "বড় প্রতিষ্ঠান, আলাদা চাহিদা",
    limits: ["সব কিছু সীমাহীন", "সীমাহীন SMS", "আলাদা ডাটাবেস (চাহিদা অনুযায়ী)"],
    extras: ["বিজনেসের সব কিছু", "অগ্রাধিকার সাপোর্ট", "চুক্তিভিত্তিক SLA"],
  },
];

export const COMPARISON: { label: string; values: (string | boolean)[] }[] = [
  { label: "সম্পত্তি", values: ["৩", "১৫", "সীমাহীন", "সীমাহীন"] },
  { label: "ইউনিট (ফ্ল্যাট/দোকান)", values: ["৬০", "৩০০", "সীমাহীন", "সীমাহীন"] },
  { label: "স্টাফ ইউজার", values: ["৩", "১০", "সীমাহীন", "সীমাহীন"] },
  { label: "মাসিক SMS", values: ["২০০", "১,০০০", "৫,০০০", "সীমাহীন"] },
  { label: "অটো মাসিক ইনভয়েস", values: [true, true, true, true] },
  { label: "ডিপোজিট ব্যবস্থাপনা", values: [true, true, true, true] },
  { label: "Excel ইমপোর্ট", values: [true, true, true, true] },
  { label: "রোল ও প্রপার্টি-ভিত্তিক অনুমতি", values: [true, true, true, true] },
  { label: "নিজের ডোমেইন", values: [false, false, true, true] },
  { label: "AI সহকারী", values: [false, false, true, true] },
  { label: "আলাদা ডাটাবেস", values: [false, false, false, true] },
];

export const FAQS = [
  { q: "ফ্রি ট্রায়ালে কী কী পাব?", a: "যে প্যাকেজ বেছে নেবেন তার সব সুবিধা পুরো ১২ মাস বিনামূল্যে। কার্ড বা অগ্রিম টাকা লাগবে না। মেয়াদ শেষের আগে আমরা মনে করিয়ে দেব।" },
  { q: "ট্রায়াল শেষে কী হবে? আমার ডাটা কি মুছে যাবে?", a: "না। মেয়াদ শেষে ১৪ দিন সব কিছু আগের মতোই চলবে। এরপর প্যাকেজ চালু না করলে workspace সাময়িক বন্ধ থাকবে, কিন্তু আপনার সব ডাটা নিরাপদ থাকবে; পেমেন্ট করলেই আবার চালু।" },
  { q: "ভাড়াটিয়ার NID রাখা কি নিরাপদ?", a: "NID এনক্রিপ্ট করে রাখা হয়, তালিকায় শুধু শেষ ৪ সংখ্যা দেখা যায়। পুরো NID দেখতে আলাদা অনুমতি লাগে, আর প্রতিবার দেখার রেকর্ড থাকে।" },
  { q: "আমার ম্যানেজার কি সব বাড়ির হিসাব দেখতে পারবেন?", a: "আপনি ঠিক করবেন। প্রত্যেক স্টাফকে নির্দিষ্ট বাড়ি আর নির্দিষ্ট কাজের অনুমতি দেওয়া যায়, যেমন শুধু রহমান ভিলা, শুধু দেখা।" },
  { q: "bKash/Nagad এ নেওয়া ভাড়া কীভাবে রাখব?", a: "পেমেন্ট রেকর্ডে মাধ্যম ও ট্রানজেকশন আইডি দিন। একই আইডি দুবার দিলে সিস্টেম সতর্ক করবে, টাকা নিজে থেকেই পুরনো বকেয়া থেকে বণ্টন হবে।" },
  { q: "পুরনো খাতার হিসাব কি আনা যাবে?", a: "হ্যাঁ। Excel থেকে সম্পত্তি, ইউনিট ও ভাড়াটিয়া একসাথে ইমপোর্ট করা যায়। ভুল সারি আলাদা করে দেখায়।" },
  { q: "ইন্টারনেট না থাকলে?", a: "Basha Desk ক্লাউডে চলে, তাই ইন্টারনেট লাগবে। মোবাইল ডাটাতেই স্বাচ্ছন্দ্যে চলে, ভারী কিছু লোড হয় না।" },
];

export const CONTACT = {
  // ⚠ আসল যোগাযোগ তথ্য দিয়ে বদলান
  phone: "+880 1XXX-XXXXXX",
  email: "hello@bashadesk.com",
  address: "ঢাকা, বাংলাদেশ",
  hours: "শনি–বৃহস্পতি, সকাল ১০টা – সন্ধ্যা ৭টা",
};

export const SECURITY: Feature[] = [
  { icon: LockKeyhole, title: "প্রতিটি ক্লায়েন্টের ডাটা আলাদা", body: "ডাটাবেস স্তরেই এক workspace অন্যটার কিছু দেখতে পারে না (Row-Level Security)।" },
  { icon: ShieldCheck, title: "এনক্রিপ্টেড NID", body: "AES-256 এনক্রিপশন; পুরো NID দেখার প্রতিটি ঘটনা রেকর্ড হয়।" },
  { icon: ScrollText, title: "অডিট লগ", body: "কে, কখন, কী বদলেছে: সব লেখা থাকে। ইস্যু করা ইনভয়েস বদলানো যায় না।" },
];

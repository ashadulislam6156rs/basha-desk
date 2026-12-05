import { ApiError } from "./api-error";

// Backend error code → ব্যবহারকারীর বোঝার মতো বাংলা বার্তা। না থাকলে backend এর detail।
const MESSAGES: Record<string, string> = {
  ERR_UNAUTHENTICATED: "আপনার session নেই বা মেয়াদ শেষ হয়েছে। আবার লগইন করে এই কাজটি করুন।",
  ERR_FORBIDDEN: "এই কাজের অনুমতি আপনার নেই।",
  ERR_CSRF:
    "নিরাপত্তা যাচাই ব্যর্থ হয়েছে। পেজটি রিফ্রেশ করে আবার চেষ্টা করুন।",
  ERR_VALIDATION: "কিছু তথ্য সঠিক নয়। লাল চিহ্নিত ঘরগুলো দেখুন।",
  ERR_PLAN_LIMIT_REACHED:
    "আপনার প্যাকেজের সীমা শেষ। আরও যোগ করতে প্যাকেজ আপগ্রেড করুন।",
  ERR_PLAN_FEATURE_UNAVAILABLE: "এই সুবিধা আপনার প্যাকেজে নেই।",
  ERR_TRIAL_EXPIRED:
    "ট্রায়ালের মেয়াদ শেষ। নতুন তথ্য যোগ করতে প্যাকেজ চালু করুন।",
  ERR_SUBSCRIPTION_EXPIRED:
    "সাবস্ক্রিপশনের মেয়াদ শেষ। নতুন তথ্য যোগ করতে নবায়ন করুন।",
  ERR_INVALID_STATE: "এই অবস্থায় কাজটি করা যায় না।",
  ERR_PROPERTY_NOT_FOUND: "সম্পত্তিটি পাওয়া যায়নি।",
  ERR_PROPERTY_ARCHIVED: "সম্পত্তিটি আর্কাইভ করা। আগে ফিরিয়ে আনুন।",
  ERR_PROPERTY_CODE_TAKEN: "এই কোড অন্য সম্পত্তিতে আছে।",
  ERR_PROPERTY_HAS_OCCUPIED_SPACES: "চলমান ভাড়া আছে, তাই আর্কাইভ করা যাবে না।",
  ERR_PROPERTY_NOT_EMPTY:
    "সম্পত্তিতে building/space আছে। মুছে না ফেলে আর্কাইভ করুন।",
  ERR_PROPERTY_NOT_ARCHIVED: "সম্পত্তিটি আর্কাইভ করা নেই।",
  ERR_PORTFOLIO_INVALID: "পোর্টফোলিওটি পাওয়া যায়নি।",
  ERR_BUILDING_NOT_FOUND: "বিল্ডিংটি পাওয়া যায়নি।",
  ERR_BUILDING_INVALID: "বিল্ডিংটি এই সম্পত্তিতে নেই।",
  ERR_BUILDING_NAME_TAKEN: "এই নামের বিল্ডিং এই সম্পত্তিতে আগেই আছে।",
  ERR_BUILDING_NOT_EMPTY:
    "বিল্ডিংয়ে ইউনিট আছে। আগে ইউনিটগুলো সরান বা অন্য বিল্ডিংয়ে নিন।",
  ERR_FLOOR_NOT_FOUND: "তলাটি পাওয়া যায়নি।",
  ERR_FLOOR_INVALID: "তলাটি এই সম্পত্তিতে নেই।",
  ERR_FLOOR_LEVEL_TAKEN: "এই বিল্ডিংয়ে এই তলা আগেই আছে।",
  ERR_FLOOR_NOT_EMPTY: "তলায় ইউনিট আছে। আগে ইউনিটগুলো সরান বা অন্য তলায় নিন।",
  ERR_PLACEMENT_MISMATCH: "তলাটি নির্বাচিত বিল্ডিংয়ের নয়।",
  ERR_SPACE_NOT_FOUND: "ইউনিটটি পাওয়া যায়নি।",
  ERR_SPACE_ARCHIVED: "ইউনিটটি আর্কাইভ করা। আগে ফিরিয়ে আনুন।",
  ERR_SPACE_NOT_ARCHIVED: "ইউনিটটি আর্কাইভ করা নেই।",
  ERR_SPACE_HAS_HISTORY:
    "এই ইউনিটের চুক্তি/ইনভয়েসের ইতিহাস আছে, মোছা যাবে না। আর্কাইভ করুন।",
  ERR_SPACE_CODE_TAKEN: "এই কোডের space এই সম্পত্তিতে আগেই আছে।",
  ERR_SPACE_IN_USE: "চলমান বা রিজার্ভ করা space এ এটা করা যায় না।",
  ERR_SPACE_VERSION_CONFLICT:
    "অন্য কেউ এটা মাত্র বদলেছে। রিফ্রেশ করে আবার চেষ্টা করুন।",
  ERR_SPACE_UNAVAILABLE: "space টি আর খালি নেই।",
  ERR_SPACE_DOUBLE_BOOKED: "এই তারিখে space টিতে আরেকটি চলমান চুক্তি আছে।",
  ERR_RENTER_PHONE_EXISTS: "এই নম্বর আগেই আছে।",
  ERR_RENTER_HAS_HISTORY:
    "এই ভাড়াটিয়ার চুক্তি/পেমেন্টের ইতিহাস আছে, মোছা যাবে না।",
  ERR_AGREEMENT_VERSION_CONFLICT:
    "অন্য কেউ চুক্তিটি মাত্র বদলেছে। রিফ্রেশ করে আবার চেষ্টা করুন।",
  ERR_AGREEMENT_NOT_DRAFT: "শুধু খসড়া চুক্তি সম্পাদনা করা যায়।",
  ERR_AGREEMENT_HAS_INVOICES:
    "চুক্তিতে ইনভয়েস হয়ে গেছে, বাতিল নয়, শেষ করুন।",
  ERR_DEPOSIT_NOT_SETTLED: "আগে ডিপোজিট ফেরত দিন।",
  ERR_DEPOSIT_INSUFFICIENT: "ডিপোজিট ব্যালান্স যথেষ্ট নয়।",
  ERR_DEPOSIT_EXCEEDS_AGREED:
    "চুক্তির ডিপোজিটের চেয়ে বেশি জমা নেওয়া যায় না।",
  ERR_INVOICE_VERSION_CONFLICT:
    "অন্য কেউ ইনভয়েসটি মাত্র বদলেছে। রিফ্রেশ করে আবার চেষ্টা করুন।",
  ERR_INVOICE_NOT_DRAFT:
    "ইস্যু করা ইনভয়েস বদলানো যায় না। বাতিল করে নতুন বানান।",
  ERR_INVOICE_HAS_PAYMENTS: "ইনভয়েসে পেমেন্ট আছে। আগে পেমেন্ট ফেরত দিন।",
  ERR_NID_ENCRYPTION_UNAVAILABLE: "এই সার্ভারে NID সংরক্ষণ চালু নেই।",
};

/** UI তে দেখানোর বার্তা; নেটওয়ার্ক বন্ধ হলে আলাদা বার্তা। */
export function errorMessage(
  error: unknown,
  fallback = "কাজটি করা যায়নি। আবার চেষ্টা করুন।",
) {
  if (error instanceof ApiError) {
    if (error.status === 0)
      return "সার্ভারের সাথে সংযোগ হচ্ছে না। ইন্টারনেট দেখে আবার চেষ্টা করুন।";
    return MESSAGES[error.code] ?? error.message ?? fallback;
  }
  return fallback;
}

import { ApiError } from "./api-error";
import { tr } from "@/lib/ui-language";

// Backend error code → ব্যবহারকারীর বোঝার মতো বাংলা বার্তা। না থাকলে backend এর detail।
const MESSAGES: Record<string, [bn: string, en: string]> = {
  ERR_UNAUTHENTICATED: [
    "আপনার session নেই বা মেয়াদ শেষ হয়েছে। আবার লগইন করে এই কাজটি করুন।",
    "Your session is missing or has expired. Log in again and retry.",
  ],
  ERR_FORBIDDEN: [
    "এই কাজের অনুমতি আপনার নেই।",
    "You do not have permission to do this.",
  ],
  ERR_CSRF: [
    "নিরাপত্তা যাচাই ব্যর্থ হয়েছে। পেজটি রিফ্রেশ করে আবার চেষ্টা করুন।",
    "Security check failed. Refresh the page and try again.",
  ],
  ERR_VALIDATION: [
    "কিছু তথ্য সঠিক নয়। লাল চিহ্নিত ঘরগুলো দেখুন।",
    "Some information is incorrect. Check the fields marked in red.",
  ],
  ERR_PLAN_LIMIT_REACHED: [
    "আপনার প্যাকেজের সীমা শেষ। আরও যোগ করতে প্যাকেজ আপগ্রেড করুন।",
    "You have reached your plan limit. Upgrade your plan to add more.",
  ],
  ERR_PLAN_FEATURE_UNAVAILABLE: [
    "এই সুবিধা আপনার প্যাকেজে নেই।",
    "This feature is not available in your plan.",
  ],
  ERR_TRIAL_EXPIRED: [
    "ট্রায়ালের মেয়াদ শেষ। নতুন তথ্য যোগ করতে প্যাকেজ চালু করুন।",
    "Your trial has ended. Activate a plan to add new data.",
  ],
  ERR_SUBSCRIPTION_EXPIRED: [
    "সাবস্ক্রিপশনের মেয়াদ শেষ। নতুন তথ্য যোগ করতে নবায়ন করুন।",
    "Your subscription has expired. Renew it to add new data.",
  ],
  ERR_INVALID_STATE: [
    "এই অবস্থায় কাজটি করা যায় না।",
    "This action cannot be done in the current state.",
  ],
  ERR_PROPERTY_NOT_FOUND: [
    "সম্পত্তিটি পাওয়া যায়নি।",
    "Property not found.",
  ],
  ERR_PROPERTY_ARCHIVED: [
    "সম্পত্তিটি আর্কাইভ করা। আগে ফিরিয়ে আনুন।",
    "This property is archived. Restore it first.",
  ],
  ERR_PROPERTY_CODE_TAKEN: [
    "এই কোড অন্য সম্পত্তিতে আছে।",
    "This code is already used by another property.",
  ],
  ERR_PROPERTY_HAS_OCCUPIED_SPACES: [
    "চলমান ভাড়া আছে, তাই আর্কাইভ করা যাবে না।",
    "There are active rentals, so it cannot be archived.",
  ],
  ERR_PROPERTY_NOT_EMPTY: [
    "সম্পত্তিতে building/space আছে। মুছে না ফেলে আর্কাইভ করুন।",
    "The property has buildings/spaces. Archive it instead of deleting.",
  ],
  ERR_PROPERTY_NOT_ARCHIVED: [
    "সম্পত্তিটি আর্কাইভ করা নেই।",
    "The property is not archived.",
  ],
  ERR_PORTFOLIO_INVALID: [
    "পোর্টফোলিওটি পাওয়া যায়নি।",
    "Portfolio not found.",
  ],
  ERR_BUILDING_NOT_FOUND: [
    "বিল্ডিংটি পাওয়া যায়নি।",
    "Building not found.",
  ],
  ERR_BUILDING_INVALID: [
    "বিল্ডিংটি এই সম্পত্তিতে নেই।",
    "This building does not belong to this property.",
  ],
  ERR_BUILDING_NAME_TAKEN: [
    "এই নামের বিল্ডিং এই সম্পত্তিতে আগেই আছে।",
    "A building with this name already exists in this property.",
  ],
  ERR_BUILDING_NOT_EMPTY: [
    "বিল্ডিংয়ে ইউনিট আছে। আগে ইউনিটগুলো সরান বা অন্য বিল্ডিংয়ে নিন।",
    "The building has units. Remove them or move them to another building first.",
  ],
  ERR_FLOOR_NOT_FOUND: [
    "তলাটি পাওয়া যায়নি।",
    "Floor not found.",
  ],
  ERR_FLOOR_INVALID: [
    "তলাটি এই সম্পত্তিতে নেই।",
    "This floor does not belong to this property.",
  ],
  ERR_FLOOR_LEVEL_TAKEN: [
    "এই বিল্ডিংয়ে এই তলা আগেই আছে।",
    "This floor already exists in this building.",
  ],
  ERR_FLOOR_NOT_EMPTY: [
    "তলায় ইউনিট আছে। আগে ইউনিটগুলো সরান বা অন্য তলায় নিন।",
    "The floor has units. Remove them or move them to another floor first.",
  ],
  ERR_PLACEMENT_MISMATCH: [
    "তলাটি নির্বাচিত বিল্ডিংয়ের নয়।",
    "The floor does not belong to the selected building.",
  ],
  ERR_SPACE_NOT_FOUND: [
    "ইউনিটটি পাওয়া যায়নি।",
    "Unit not found.",
  ],
  ERR_SPACE_ARCHIVED: [
    "ইউনিটটি আর্কাইভ করা। আগে ফিরিয়ে আনুন।",
    "This unit is archived. Restore it first.",
  ],
  ERR_SPACE_NOT_ARCHIVED: [
    "ইউনিটটি আর্কাইভ করা নেই।",
    "This unit is not archived.",
  ],
  ERR_SPACE_HAS_HISTORY: [
    "এই ইউনিটের চুক্তি/ইনভয়েসের ইতিহাস আছে, মোছা যাবে না। আর্কাইভ করুন।",
    "This unit has agreement/invoice history and cannot be deleted. Archive it.",
  ],
  ERR_SPACE_CODE_TAKEN: [
    "এই কোডের space এই সম্পত্তিতে আগেই আছে।",
    "A space with this code already exists in this property.",
  ],
  ERR_SPACE_IN_USE: [
    "চলমান বা রিজার্ভ করা space এ এটা করা যায় না।",
    "This cannot be done on an occupied or reserved space.",
  ],
  ERR_SPACE_VERSION_CONFLICT: [
    "অন্য কেউ এটা মাত্র বদলেছে। রিফ্রেশ করে আবার চেষ্টা করুন।",
    "Someone else just changed this. Refresh and try again.",
  ],
  ERR_SPACE_UNAVAILABLE: [
    "space টি আর খালি নেই।",
    "The space is no longer vacant.",
  ],
  ERR_SPACE_DOUBLE_BOOKED: [
    "এই তারিখে space টিতে আরেকটি চলমান চুক্তি আছে।",
    "The space has another active agreement on this date.",
  ],
  ERR_RENTER_PHONE_EXISTS: [
    "এই নম্বর আগেই আছে।",
    "This number already exists.",
  ],
  ERR_RENTER_HAS_HISTORY: [
    "এই ভাড়াটিয়ার চুক্তি/পেমেন্টের ইতিহাস আছে, মোছা যাবে না।",
    "This renter has agreement/payment history and cannot be deleted.",
  ],
  ERR_AGREEMENT_VERSION_CONFLICT: [
    "অন্য কেউ চুক্তিটি মাত্র বদলেছে। রিফ্রেশ করে আবার চেষ্টা করুন।",
    "Someone else just changed this agreement. Refresh and try again.",
  ],
  ERR_AGREEMENT_NOT_DRAFT: [
    "শুধু খসড়া চুক্তি সম্পাদনা করা যায়।",
    "Only draft agreements can be edited.",
  ],
  ERR_AGREEMENT_HAS_INVOICES: [
    "চুক্তিতে ইনভয়েস হয়ে গেছে, বাতিল নয়, শেষ করুন।",
    "The agreement already has invoices. End it instead of cancelling.",
  ],
  ERR_DEPOSIT_NOT_SETTLED: [
    "আগে ডিপোজিট ফেরত দিন।",
    "Refund the deposit first.",
  ],
  ERR_DEPOSIT_INSUFFICIENT: [
    "ডিপোজিট ব্যালান্স যথেষ্ট নয়।",
    "Deposit balance is insufficient.",
  ],
  ERR_DEPOSIT_EXCEEDS_AGREED: [
    "চুক্তির ডিপোজিটের চেয়ে বেশি জমা নেওয়া যায় না।",
    "Cannot collect more than the agreed deposit.",
  ],
  ERR_INVOICE_VERSION_CONFLICT: [
    "অন্য কেউ ইনভয়েসটি মাত্র বদলেছে। রিফ্রেশ করে আবার চেষ্টা করুন।",
    "Someone else just changed this invoice. Refresh and try again.",
  ],
  ERR_INVOICE_NOT_DRAFT: [
    "ইস্যু করা ইনভয়েস বদলানো যায় না। বাতিল করে নতুন বানান।",
    "An issued invoice cannot be changed. Void it and create a new one.",
  ],
  ERR_INVOICE_HAS_PAYMENTS: [
    "ইনভয়েসে পেমেন্ট আছে। আগে পেমেন্ট ফেরত দিন।",
    "The invoice has payments. Refund the payments first.",
  ],
  ERR_CURRENT_PASSWORD: [
    "বর্তমান পাসওয়ার্ডটি ঠিক নয়।",
    "The current password is incorrect.",
  ],
  ERR_AVATAR_TYPE: [
    "শুধু JPEG, PNG বা WebP ছবি দেওয়া যাবে।",
    "Only JPEG, PNG or WebP images are allowed.",
  ],
  ERR_NID_ENCRYPTION_UNAVAILABLE: [
    "এই সার্ভারে NID সংরক্ষণ চালু নেই।",
    "NID storage is not enabled on this server.",
  ],
};

/** UI তে দেখানোর বার্তা; নেটওয়ার্ক বন্ধ হলে আলাদা বার্তা। */
export function errorMessage(
  error: unknown,
  fallback = tr("কাজটি করা যায়নি। আবার চেষ্টা করুন।", "The action could not be completed. Please try again."),
) {
  if (error instanceof ApiError) {
    if (error.status === 0)
      return tr("সার্ভারের সাথে সংযোগ হচ্ছে না। ইন্টারনেট দেখে আবার চেষ্টা করুন।", "Cannot reach the server. Check your internet and try again.");
    const entry = MESSAGES[error.code];
    return (entry ? tr(entry[0], entry[1]) : undefined) ?? error.message ?? fallback;
  }
  return fallback;
}

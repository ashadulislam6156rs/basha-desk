import { Bell, Building2, FileText, LayoutDashboard, ReceiptText, Search, UsersRound } from "lucide-react";
import { Money } from "@/components/common/money";
import { StatusPill } from "@/components/common/status-pill";
import { cn } from "@/lib/utils";

// নমুনা ডাটা (demo workspace এর মতো); আসল app এর StatusPill/Money দিয়ে আঁকা, তাই চেহারা হুবহু
const ROWS = [
  { name: "মোঃ কামাল হোসেন", unit: "রহমান ভিলা · 1A", amount: "28080.00", status: "PAID" },
  { name: "নাসরিন আক্তার", unit: "রহমান ভিলা · 1B", amount: "20500.00", status: "PARTIALLY_PAID" },
  { name: "আলম ট্রেডার্স", unit: "গুলশান প্লাজা · দোকান ১", amount: "39500.00", status: "OVERDUE" },
  { name: "তানভীর আহমেদ", unit: "রহমান ভিলা · 2A", amount: "25580.00", status: "ISSUED" },
];
const BARS = [42, 58, 51, 66, 72, 61, 80, 77, 88, 84, 93, 98];

/** Marketing এর জন্য app এর ড্যাশবোর্ডের "স্ক্রিনশট" (HTML, ছবি নয়: সব স্ক্রিনে ধারালো) */
export function AppPreview({ className }: { className?: string }) {
  return (
    <div className={cn("overflow-hidden rounded-2xl border border-border bg-white shadow-[0_40px_100px_-30px_rgb(17_79_77/0.45)] ring-1 ring-black/5", className)} aria-label="Basha Desk ড্যাশবোর্ডের নমুনা" role="img">
      {/* browser bar */}
      <div className="flex items-center gap-3 border-b border-border bg-[#f3f7f6] px-4 py-2.5">
        <div className="flex gap-1.5" aria-hidden="true">
          <span className="size-3 rounded-full bg-[#ff5f57]" />
          <span className="size-3 rounded-full bg-[#febc2e]" />
          <span className="size-3 rounded-full bg-[#28c840]" />
        </div>
        <div className="mx-auto flex w-full max-w-xs items-center gap-2 rounded-md bg-white px-3 py-1 text-xs text-muted-foreground ring-1 ring-border">
          <span aria-hidden="true">🔒</span> rahman.bashadesk.com/dashboard
        </div>
      </div>

      <div className="flex">
        {/* mini sidebar */}
        <div className="hidden w-14 shrink-0 flex-col items-center gap-2 border-r border-border bg-white py-4 sm:flex" aria-hidden="true">
          {[LayoutDashboard, Building2, UsersRound, FileText, ReceiptText].map((Icon, i) => (
            <span key={i} className={cn("grid size-9 place-items-center rounded-lg", i === 0 ? "bg-secondary text-primary" : "text-muted-foreground")}>
              <Icon className="size-4" />
            </span>
          ))}
        </div>

        <div className="min-w-0 flex-1 bg-[#f7faf9] p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-muted-foreground">ডেমো প্রপার্টিজ লিমিটেড</p>
              <p className="font-semibold text-[#0f1f1e]">ড্যাশবোর্ড</p>
            </div>
            <div className="flex items-center gap-2" aria-hidden="true">
              <span className="hidden items-center gap-1.5 rounded-md bg-white px-2.5 py-1.5 text-xs text-muted-foreground ring-1 ring-border sm:flex">
                <Search className="size-3.5" /> খুঁজুন…
              </span>
              <span className="relative grid size-8 place-items-center rounded-md bg-white ring-1 ring-border">
                <Bell className="size-4 text-muted-foreground" />
                <span className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-[#e6a34b]" />
              </span>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2.5">
            {[
              { label: "এই মাসের আদায়", value: <Money value="412500.00" className="text-[13px] font-bold sm:text-base" /> },
              { label: "মোট বকেয়া", value: <Money value="59500.00" tone="due" className="text-[13px] sm:text-base" /> },
              { label: "খালি ইউনিট", value: <span className="text-[13px] font-bold sm:text-base">৪ / ১৮</span> },
            ].map((k) => (
              <div key={k.label} className="rounded-xl bg-white p-2.5 ring-1 ring-border sm:p-3">
                <p className="truncate text-[10px] text-muted-foreground sm:text-xs">{k.label}</p>
                <div className="mt-1">{k.value}</div>
              </div>
            ))}
          </div>

          <div className="mt-3 grid gap-3 lg:grid-cols-[1.5fr_1fr]">
            <div className="rounded-xl bg-white ring-1 ring-border">
              <p className="border-b border-border px-3 py-2 text-xs font-semibold">সাম্প্রতিক ইনভয়েস</p>
              <ul className="divide-y divide-border">
                {ROWS.map((r) => (
                  <li key={r.name} className="flex items-center justify-between gap-2 px-3 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-[#0f1f1e]">{r.name}</p>
                      <p className="truncate text-[10px] text-muted-foreground">{r.unit}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Money value={r.amount} className="hidden text-xs sm:inline" />
                      <StatusPill kind="invoice" status={r.status} className="text-[10px]" />
                    </div>
                  </li>
                ))}
              </ul>
            </div>
            <div className="hidden rounded-xl bg-white p-3 ring-1 ring-border lg:block">
              <p className="text-xs font-semibold">মাসিক আদায়</p>
              <div className="mt-3 flex h-28 items-end gap-1.5" aria-hidden="true">
                {BARS.map((h, i) => (
                  <span key={i} className={cn("flex-1 rounded-t", i === BARS.length - 1 ? "bg-[#e6a34b]" : "bg-[#114f4d]/80")} style={{ height: `${h}%` }} />
                ))}
              </div>
              <p className="mt-2 text-[10px] text-muted-foreground">গত ১২ মাস</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

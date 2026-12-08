import { Building2, CreditCard, DoorOpen, FileText, LayoutDashboard, Layers, ReceiptText, Settings, UsersRound, Wallet, PiggyBank, ChartNoAxesCombined, Wrench, Bell, type LucideIcon } from "lucide-react";

export type NavItem = {
  label: string;
  labelEn: string;
  href: string;
  icon: LucideIcon;
  /** এই permission না থাকলে মেনুতে দেখাবে না (role-ভিত্তিক মেনু, AppFlow §1.4) */
  permission?: string;
  /** মোবাইলের নিচের নেভিগেশনে (সর্বোচ্চ ৪ + "আরও") */
  bottom?: boolean;
};

export const WORKSPACE_NAV: NavItem[] = [
  { label: "ড্যাশবোর্ড", labelEn: "Dashboard", href: "/dashboard", icon: LayoutDashboard, bottom: true },
  { label: "সম্পত্তি ও ভবন", labelEn: "Properties & Buildings", href: "/properties", icon: Building2, permission: "property.view", bottom: true },
  { label: "জায়গা", labelEn: "Spaces", href: "/spaces", icon: DoorOpen, permission: "space.view" },
  { label: "জায়গার ধরন", labelEn: "Space Types", href: "/space-types", icon: Layers, permission: "space.view" },
  { label: "ভাড়াটিয়া", labelEn: "Renters", href: "/renters", icon: UsersRound, permission: "renter.view", bottom: true },
  { label: "ভাড়া বরাদ্দ ও চুক্তি", labelEn: "Allocations & Agreements", href: "/agreements", icon: FileText, permission: "agreement.view" },
  { label: "ইনভয়েস", labelEn: "Invoices", href: "/invoices", icon: ReceiptText, permission: "invoice.view", bottom: true },
  { label: "পেমেন্ট", labelEn: "Payments", href: "/payments", icon: Wallet, permission: "payment.view" },
  { label: "জামানত", labelEn: "Deposits", href: "/deposits", icon: PiggyBank, permission: "deposit.view" },
  { label: "খরচ", labelEn: "Expenses", href: "/expenses", icon: ReceiptText, permission: "expense.view" },
  { label: "রিপোর্ট", labelEn: "Reports", href: "/reports", icon: ChartNoAxesCombined, permission: "report.view" },
  { label: "মেরামত", labelEn: "Maintenance", href: "/maintenance", icon: Wrench, permission: "maintenance.view" },
  { label: "নোটিশ", labelEn: "Notices", href: "/notices", icon: Bell, permission: "notice.view" },
  { label: "চার্জের ধরন", labelEn: "Charge Types", href: "/charge-types", icon: ReceiptText, permission: "agreement.view" },
  { label: "সেটিংস", labelEn: "Settings", href: "/settings", icon: Settings },
];

export function visibleNav(permissions: readonly string[]) {
  return WORKSPACE_NAV.filter((item) => !item.permission || permissions.includes(item.permission));
}

export function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

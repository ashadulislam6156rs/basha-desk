import { Building2, DoorOpen, FileText, LayoutDashboard, Layers, ReceiptText, Settings, UsersRound, type LucideIcon } from "lucide-react";

export type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  /** এই permission না থাকলে মেনুতে দেখাবে না (role-ভিত্তিক মেনু, AppFlow §1.4) */
  permission?: string;
  /** মোবাইলের নিচের নেভিগেশনে (সর্বোচ্চ ৪ + "আরও") */
  bottom?: boolean;
};

export const WORKSPACE_NAV: NavItem[] = [
  { label: "ড্যাশবোর্ড", href: "/dashboard", icon: LayoutDashboard, bottom: true },
  { label: "সম্পত্তি ও ভবন", href: "/properties", icon: Building2, permission: "property.view", bottom: true },
  { label: "জায়গা (Spaces)", href: "/spaces", icon: DoorOpen, permission: "space.view" },
  { label: "জায়গার ধরন / Space Types", href: "/space-types", icon: Layers, permission: "space.view" },
  { label: "ভাড়াটিয়া", href: "/renters", icon: UsersRound, permission: "renter.view", bottom: true },
  { label: "ভাড়া বরাদ্দ ও চুক্তি", href: "/agreements", icon: FileText, permission: "agreement.view" },
  { label: "ইনভয়েস", href: "/invoices", icon: ReceiptText, permission: "invoice.view", bottom: true },
  { label: "সেটিংস", href: "/settings", icon: Settings },
];

export function visibleNav(permissions: readonly string[]) {
  return WORKSPACE_NAV.filter((item) => !item.permission || permissions.includes(item.permission));
}

export function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

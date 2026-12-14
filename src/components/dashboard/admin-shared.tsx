import type { ReactNode } from "react";
import { LayoutDashboard, Store, Users, Package, Inbox, Wallet, TicketPercent } from "lucide-react";
import { DashboardShell, type NavItem } from "@/components/dashboard/DashboardShell";

export const ADMIN_NAV: NavItem[] = [
  { to: "/admin", label: "Overview", icon: LayoutDashboard },
  { to: "/admin/vendors", label: "Vendors", icon: Store },
  { to: "/admin/users", label: "Users", icon: Users },
  { to: "/admin/orders", label: "Orders", icon: Package },
  { to: "/admin/payouts", label: "Payouts", icon: Wallet },
  { to: "/admin/coupons", label: "Coupons", icon: TicketPercent },
  { to: "/admin/messages", label: "Messages", icon: Inbox },
];

export function AdminPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <DashboardShell title={title} role="admin" nav={ADMIN_NAV}>
      {children}
    </DashboardShell>
  );
}

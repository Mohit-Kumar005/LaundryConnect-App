import { LayoutDashboard, MapPin, Package, ShoppingBag } from "lucide-react";
import type { NavItem } from "@/components/dashboard/DashboardShell";

export const CUSTOMER_NAV: NavItem[] = [
  { to: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { to: "/vendors", label: "Book", icon: ShoppingBag },
  { to: "/orders", label: "Orders", icon: Package },
  { to: "/checkout", label: "Checkout", icon: MapPin },
];

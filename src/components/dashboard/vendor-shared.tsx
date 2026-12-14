import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { BarChart3, LayoutDashboard, MessageSquare, Package, Store, Tags } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DashboardShell, EmptyState, type NavItem } from "@/components/dashboard/DashboardShell";
import { useAuth } from "@/hooks/useAuth";
import { myVendorQuery } from "@/lib/vendor";
import type { VendorRow } from "@/lib/queries";

export const VENDOR_NAV: NavItem[] = [
  { to: "/vendor", label: "Overview", icon: LayoutDashboard },
  { to: "/vendor/orders", label: "Orders", icon: Package },
  { to: "/vendor/analytics", label: "Analytics", icon: BarChart3 },
  { to: "/vendor/reviews", label: "Reviews", icon: MessageSquare },
  { to: "/vendor/pricing", label: "Pricing", icon: Tags },
  { to: "/vendor/shop", label: "Shop", icon: Store },
];

export function useMyVendor() {
  const { user } = useAuth();
  return useQuery({ ...myVendorQuery(user?.id ?? ""), enabled: Boolean(user?.id) });
}

export function VendorStatusBadge({ status }: { status: string }) {
  const tone = status === "APPROVED" ? "default" : status === "REJECTED" || status === "SUSPENDED" ? "destructive" : "secondary";
  return <Badge variant={tone as "default" | "secondary" | "destructive"}>{status}</Badge>;
}

/** Renders the vendor dashboard chrome and only calls children once a shop exists. */
export function VendorPage({
  title,
  children,
}: {
  title: string;
  children: (vendor: VendorRow) => ReactNode;
}) {
  const { data: vendor, isLoading } = useMyVendor();

  return (
    <DashboardShell title={title} role="vendor" nav={VENDOR_NAV}>
      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading your shop…</p>
      ) : !vendor ? (
        <EmptyState
          title="Register your laundry shop"
          body="Add your business details to get listed. An administrator reviews and approves new shops before they appear in the marketplace."
          action={
            <Button asChild>
              <Link to="/vendor/shop">Register shop</Link>
            </Button>
          }
        />
      ) : (
        children(vendor)
      )}
    </DashboardShell>
  );
}

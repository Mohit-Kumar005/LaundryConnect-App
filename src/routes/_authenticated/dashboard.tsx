import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Clock, Package, Star, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DashboardShell, EmptyState, StatCard } from "@/components/dashboard/DashboardShell";
import { CUSTOMER_NAV } from "@/lib/nav";
import { useAuth } from "@/hooks/useAuth";
import { formatINR } from "@/lib/roles";
import { ACTIVE_STATUSES, myOrdersQuery, ORDER_STATUS_LABELS } from "@/lib/orders";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Customer dashboard | LaundryConnect" },
      { name: "description", content: "Your laundry activity: active pickups, completed orders and total spend." },
    ],
  }),
  component: CustomerDashboard,
});

function CustomerDashboard() {
  const { profile, user } = useAuth();
  const firstName = (profile?.full_name ?? "there").split(" ")[0];
  const { data: orders } = useQuery({ ...myOrdersQuery(user?.id ?? ""), enabled: Boolean(user?.id) });

  const list = orders ?? [];
  const active = list.filter((o) => ACTIVE_STATUSES.includes(o.status));
  const completed = list.filter((o) => o.status === "DELIVERED");
  const spent = completed.reduce((n, o) => n + Number(o.total_amount), 0);

  return (
    <DashboardShell title={`Welcome back, ${firstName}`} role="customer" nav={CUSTOMER_NAV}>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Active orders" value={active.length} icon={Package} hint="Currently in progress" />
        <StatCard label="Completed" value={completed.length} icon={Clock} hint="Lifetime orders" />
        <StatCard label="Total spent" value={formatINR(spent)} icon={Wallet} hint="Across all vendors" />
        <StatCard label="Vendors used" value={new Set(list.map((o) => o.vendor_id)).size} icon={Star} hint="Unique partners" />
      </div>

      <div className="mt-6">
        {list.length === 0 ? (
          <EmptyState
            title="No orders yet"
            body="Browse verified laundry vendors near you, compare rates per garment and book a pickup slot."
            action={
              <Button asChild>
                <Link to="/vendors">Find a vendor</Link>
              </Button>
            }
          />
        ) : (
          <div className="card-surface p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Recent orders</h2>
              <Button asChild variant="ghost" size="sm">
                <Link to="/orders">
                  View all <ArrowRight className="size-4" />
                </Link>
              </Button>
            </div>
            <ul className="mt-4 space-y-3">
              {list.slice(0, 5).map((o) => (
                <li key={o.id} className="flex flex-wrap items-center gap-3 border-b border-border pb-3 last:border-0">
                  <span className="flex-1 text-sm">
                    <span className="font-medium">{o.order_number}</span>
                    <span className="block text-muted-foreground">{o.vendors?.business_name}</span>
                  </span>
                  <Badge variant={ACTIVE_STATUSES.includes(o.status) ? "default" : "secondary"}>
                    {ORDER_STATUS_LABELS[o.status]}
                  </Badge>
                  <span className="text-sm font-semibold">{formatINR(Number(o.total_amount))}</span>
                  <Button asChild variant="ghost" size="sm">
                    <Link to="/orders/$orderId" params={{ orderId: o.id }}>
                      Track
                    </Link>
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </DashboardShell>
  );
}

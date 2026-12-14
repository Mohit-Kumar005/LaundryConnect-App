import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Clock, IndianRupee, Package, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { StatCard } from "@/components/dashboard/DashboardShell";
import { VendorPage, VendorStatusBadge } from "@/components/dashboard/vendor-shared";
import { vendorOrdersQuery } from "@/lib/vendor";
import { ACTIVE_STATUSES, ORDER_STATUS_LABELS } from "@/lib/orders";
import { formatINR } from "@/lib/roles";
import type { VendorRow } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/vendor/")({
  head: () => ({
    meta: [
      { title: "Vendor dashboard | LaundryConnect" },
      {
        name: "description",
        content: "Track incoming laundry orders, earnings and shop performance on LaundryConnect.",
      },
      { property: "og:title", content: "Vendor dashboard | LaundryConnect" },
      {
        property: "og:description",
        content: "Track incoming laundry orders, earnings and shop performance.",
      },
    ],
  }),
  component: VendorOverview,
});

function VendorOverview() {
  return (
    <VendorPage title="Vendor dashboard">{(vendor) => <Overview vendor={vendor} />}</VendorPage>
  );
}

function Overview({ vendor }: { vendor: VendorRow }) {
  const { data: orders = [] } = useQuery(vendorOrdersQuery(vendor.id));
  const pending = orders.filter((o) => o.status === "PENDING");
  const active = orders.filter((o) => ACTIVE_STATUSES.includes(o.status));
  const earnings = orders
    .filter((o) => o.status === "DELIVERED")
    .reduce((n, o) => n + Number(o.total_amount), 0);

  return (
    <div className="space-y-6">
      <div className="card-surface flex flex-wrap items-center gap-3 p-5">
        <div className="min-w-0">
          <p className="font-display truncate text-lg font-semibold">{vendor.business_name}</p>
          <p className="text-sm text-muted-foreground">
            {vendor.area ? `${vendor.area}, ` : ""}
            {vendor.city}
          </p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <VendorStatusBadge status={vendor.status} />
          <Button variant="outline" size="sm" asChild>
            <Link to="/vendor/shop">Edit shop</Link>
          </Button>
        </div>
      </div>

      {vendor.status !== "APPROVED" ? (
        <div className="rounded-xl border border-border bg-secondary/50 p-4 text-sm">
          Your shop is <strong>{vendor.status.toLowerCase()}</strong>. It becomes visible in the
          marketplace once an administrator approves it. Meanwhile you can publish your rate card.
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Pending orders"
          value={pending.length}
          icon={Package}
          hint="Awaiting acceptance"
        />
        <StatCard label="Active orders" value={active.length} icon={Clock} hint="In the pipeline" />
        <StatCard
          label="Earnings"
          value={formatINR(earnings)}
          icon={IndianRupee}
          hint="Delivered orders"
        />
        <StatCard
          label="Rating"
          value={vendor.rating_count ? vendor.rating.toFixed(1) : "—"}
          icon={Star}
          hint={`${vendor.rating_count} reviews`}
        />
      </div>

      <div className="card-surface p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Latest orders</h2>
          <Button variant="ghost" size="sm" asChild>
            <Link to="/vendor/orders">View all</Link>
          </Button>
        </div>
        {orders.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">No orders yet.</p>
        ) : (
          <ul className="mt-4 divide-y divide-border">
            {orders.slice(0, 5).map((o) => (
              <li key={o.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                <span className="font-medium">{o.order_number}</span>
                <Badge variant="secondary">{ORDER_STATUS_LABELS[o.status]}</Badge>
                <span className="text-muted-foreground">
                  {o.pickup_date} · {o.pickup_slot}
                </span>
                <span className="ml-auto font-medium">{formatINR(Number(o.total_amount))}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

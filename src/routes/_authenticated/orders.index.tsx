import { useState } from "react";
import { Input } from "@/components/ui/input";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Package } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DashboardShell, EmptyState } from "@/components/dashboard/DashboardShell";
import { CUSTOMER_NAV } from "@/lib/nav";
import { useAuth } from "@/hooks/useAuth";
import { formatINR } from "@/lib/roles";
import { ACTIVE_STATUSES, myOrdersQuery, ORDER_STATUS_LABELS } from "@/lib/orders";

export const Route = createFileRoute("/_authenticated/orders/")({
  head: () => ({
    meta: [
      { title: "My laundry orders | LaundryConnect" },
      { name: "description", content: "Track every laundry pickup, wash and delivery you booked on LaundryConnect." },
    ],
  }),
  component: OrdersPage,
});

function OrdersPage() {
  const { user } = useAuth();
  const { data: orders, isLoading } = useQuery({
    ...myOrdersQuery(user?.id ?? ""),
    enabled: Boolean(user?.id),
  });

  const [tab, setTab] = useState<"all" | "active" | "done" | "cancelled">("all");
  const [term, setTerm] = useState("");
  const q = term.trim().toLowerCase();
  const list = (orders ?? []).filter((o) => {
    if (tab === "active" && !ACTIVE_STATUSES.includes(o.status)) return false;
    if (tab === "done" && o.status !== "DELIVERED") return false;
    if (tab === "cancelled" && o.status !== "CANCELLED" && o.status !== "REJECTED") return false;
    return !q || o.order_number.toLowerCase().includes(q) || (o.vendors?.business_name ?? "").toLowerCase().includes(q);
  });
  const hasAny = (orders ?? []).length > 0;

  return (
    <DashboardShell title="My orders" role="customer" nav={CUSTOMER_NAV}>
      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading your orders…</p>
      ) : !hasAny ? (
        <EmptyState
          title="No orders yet"
          body="Once you book a pickup, every order and its live status shows up here."
          action={
            <Button asChild>
              <Link to="/vendors">Find a vendor</Link>
            </Button>
          }
        />
      ) : (
        <>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          {([["all", "All"], ["active", "Active"], ["done", "Delivered"], ["cancelled", "Cancelled"]] as const).map(([k, l]) => (
            <Button key={k} size="sm" variant={tab === k ? "default" : "outline"} onClick={() => setTab(k)}>
              {l}
            </Button>
          ))}
          <Input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Search order or shop" className="h-9 sm:ml-auto sm:max-w-xs" />
        </div>
        {list.length === 0 ? <p className="text-sm text-muted-foreground">No orders match.</p> : null}
        <ul className="space-y-3">
          {list.map((o) => (
            <li key={o.id} className="card-surface flex flex-wrap items-center gap-4 p-4">
              <span className="grid size-10 place-items-center rounded-lg bg-secondary text-primary">
                <Package className="size-5" />
              </span>
              <div className="min-w-[180px] flex-1">
                <p className="font-medium">
                  {o.order_number} · {o.vendors?.business_name ?? "Vendor"}
                </p>
                <p className="text-sm text-muted-foreground">
                  Pickup {o.pickup_date} · {o.pickup_slot}
                </p>
              </div>
              <Badge variant={ACTIVE_STATUSES.includes(o.status) ? "default" : "secondary"}>
                {ORDER_STATUS_LABELS[o.status]}
              </Badge>
              <span className="font-semibold">{formatINR(Number(o.total_amount))}</span>
              <Button asChild variant="ghost" size="sm">
                <Link to="/orders/$orderId" params={{ orderId: o.id }}>
                  Track <ArrowRight className="size-4" />
                </Link>
              </Button>
            </li>
          ))}
        </ul>
        </>
      )}
    </DashboardShell>
  );
}

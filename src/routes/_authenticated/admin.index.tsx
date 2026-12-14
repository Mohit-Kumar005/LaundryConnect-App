import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Inbox, IndianRupee, Package, Store, Users, Wallet } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { StatCard } from "@/components/dashboard/DashboardShell";
import { AdminPage } from "@/components/dashboard/admin-shared";
import {
  COMMISSION_RATE,
  adminOrdersQuery,
  adminUsersQuery,
  adminVendorsQuery,
  ordersByStatus,
  revenueByDay,
} from "@/lib/admin";
import { ORDER_STATUS_LABELS } from "@/lib/orders";
import { formatINR } from "@/lib/roles";

export const Route = createFileRoute("/_authenticated/admin/")({
  head: () => ({
    meta: [
      { title: "Admin overview | LaundryConnect" },
      { name: "description", content: "Marketplace revenue, vendors, users and order health at a glance." },
    ],
  }),
  component: AdminOverview,
});

function AdminOverview() {
  const vendors = useQuery(adminVendorsQuery);
  const orders = useQuery(adminOrdersQuery);
  const users = useQuery(adminUsersQuery);
  const todo = useQuery({
    queryKey: ["admin", "todo"],
    queryFn: async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const db = supabase as any;
      const [payouts, messages] = await Promise.all([
        db.from("orders").select("pickup_fee, delivery_fee").eq("status", "DELIVERED").not("delivery_partner_id", "is", null).is("payout_settled_at", null),
        db.from("contact_messages").select("id", { count: "exact", head: true }).eq("is_resolved", false),
      ]);
      const rows = (payouts.data ?? []) as { pickup_fee: number; delivery_fee: number }[];
      return {
        owed: rows.reduce((n, r) => n + Number(r.pickup_fee ?? 0) + Number(r.delivery_fee ?? 0), 0),
        jobs: rows.length,
        messages: (messages.count as number | null) ?? 0,
      };
    },
  });

  const allOrders = orders.data ?? [];
  const gmv = allOrders.reduce((n, o) => n + Number(o.total_amount), 0);
  const pendingVendors = (vendors.data ?? []).filter((v) => v.status === "PENDING");
  const chart = revenueByDay(allOrders);
  const statuses = ordersByStatus(allOrders);

  return (
    <AdminPage title="Platform administration">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Vendors"
          value={(vendors.data ?? []).filter((v) => v.status === "APPROVED").length}
          icon={Store}
          hint={`${pendingVendors.length} awaiting approval`}
        />
        <StatCard label="Users" value={(users.data ?? []).length} icon={Users} hint="Registered accounts" />
        <StatCard label="Orders" value={allOrders.length} icon={Package} hint={`GMV ${formatINR(gmv)}`} />
        <StatCard
          label="Commission"
          value={formatINR(gmv * COMMISSION_RATE)}
          icon={IndianRupee}
          hint={`${Math.round(COMMISSION_RATE * 100)}% of order value`}
        />
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <Link to="/admin/payouts">
          <StatCard label="Payouts owed" value={formatINR(todo.data?.owed ?? 0)} icon={Wallet} hint={`${todo.data?.jobs ?? 0} unpaid delivery jobs`} />
        </Link>
        <Link to="/admin/messages">
          <StatCard label="Open messages" value={todo.data?.messages ?? 0} icon={Inbox} hint="Contact form messages to answer" />
        </Link>
      </div>

      {pendingVendors.length > 0 ? (
        <div className="card-surface mt-6 flex flex-wrap items-center gap-3 p-5">
          <p className="text-sm">
            <span className="font-semibold">{pendingVendors.length}</span> vendor application
            {pendingVendors.length === 1 ? "" : "s"} waiting for review.
          </p>
          <Button size="sm" asChild className="ml-auto">
            <Link to="/admin/vendors">Review applications</Link>
          </Button>
        </div>
      ) : null}

      <div className="card-surface mt-6 p-5">
        <h2 className="text-lg font-semibold">Last 14 days</h2>
        <p className="text-sm text-muted-foreground">Gross order value and platform commission.</p>
        <div className="mt-4 h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chart} margin={{ left: -10, right: 8, top: 8 }}>
              <defs>
                <linearGradient id="gmvFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.35} />
                  <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" className="stroke-border" vertical={false} />
              <XAxis dataKey="date" tickLine={false} axisLine={false} fontSize={12} />
              <YAxis tickLine={false} axisLine={false} fontSize={12} width={60} />
              <Tooltip
                formatter={(value: number, name) => [formatINR(Number(value)), name === "gmv" ? "Order value" : "Commission"]}
              />
              <Area type="monotone" dataKey="gmv" stroke="hsl(var(--primary))" fill="url(#gmvFill)" strokeWidth={2} />
              <Area type="monotone" dataKey="commission" stroke="hsl(var(--brand-accent, var(--primary)))" fill="none" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="card-surface mt-6 p-5">
        <h2 className="text-lg font-semibold">Orders by status</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {statuses.length === 0 ? <p className="text-sm text-muted-foreground">No orders yet.</p> : null}
          {statuses.map((s) => (
            <Badge key={s.status} variant="secondary">
              {ORDER_STATUS_LABELS[s.status]} · {s.count}
            </Badge>
          ))}
        </div>
      </div>
    </AdminPage>
  );
}

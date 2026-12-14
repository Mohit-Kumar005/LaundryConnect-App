import { createFileRoute } from "@tanstack/react-router";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { VendorPage } from "@/components/dashboard/vendor-shared";
import { vendorOrdersQuery, type VendorOrderRow } from "@/lib/vendor";
import { ORDER_STATUS_LABELS } from "@/lib/orders";
import { formatINR } from "@/lib/roles";
import type { VendorRow } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/vendor/analytics")({
  head: () => ({
    meta: [
      { title: "Shop analytics | LaundryConnect" },
      { name: "description", content: "Revenue, order trends and top services for your laundry shop." },
      { property: "og:title", content: "Shop analytics | LaundryConnect" },
      { property: "og:description", content: "Revenue, order trends and top services for your laundry shop." },
    ],
  }),
  component: VendorAnalytics,
});

const PIE_COLORS = [
  "hsl(var(--primary))",
  "hsl(var(--accent, var(--secondary)))",
  "#0ea5e9",
  "#f59e0b",
  "#10b981",
  "#8b5cf6",
  "#ef4444",
  "#64748b",
];

function VendorAnalytics() {
  return <VendorPage title="Shop analytics">{(vendor) => <Analytics vendor={vendor} />}</VendorPage>;
}

function Analytics({ vendor }: { vendor: VendorRow }) {
  const { data: orders = [] } = useQuery(vendorOrdersQuery(vendor.id));

  const revenueByDay = useMemo(() => {
    const days: { date: string; label: string; revenue: number; orders: number }[] = [];
    const map = new Map<string, (typeof days)[number]>();
    for (let i = 13; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const row = {
        date: key,
        label: d.toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
        revenue: 0,
        orders: 0,
      };
      days.push(row);
      map.set(key, row);
    }
    for (const o of orders) {
      const key = o.created_at.slice(0, 10);
      const row = map.get(key);
      if (!row) continue;
      row.orders += 1;
      if (o.status === "DELIVERED") row.revenue += Number(o.total_amount);
    }
    return days;
  }, [orders]);

  const statusBreakdown = useMemo(() => {
    const counts = new Map<string, number>();
    for (const o of orders) counts.set(o.status, (counts.get(o.status) ?? 0) + 1);
    return [...counts.entries()].map(([status, value]) => ({
      name: ORDER_STATUS_LABELS[status as VendorOrderRow["status"]] ?? status,
      value,
    }));
  }, [orders]);

  const topServices = useMemo(() => {
    const totals = new Map<string, { service: string; quantity: number; revenue: number }>();
    for (const o of orders) {
      if (o.status === "CANCELLED" || o.status === "REJECTED") continue;
      for (const item of o.order_items) {
        const row = totals.get(item.service_name) ?? {
          service: item.service_name,
          quantity: 0,
          revenue: 0,
        };
        row.quantity += item.quantity;
        row.revenue += Number(item.line_total);
        totals.set(item.service_name, row);
      }
    }
    return [...totals.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 6);
  }, [orders]);

  if (orders.length === 0) {
    return (
      <div className="card-surface p-6 text-sm text-muted-foreground">
        Analytics will appear here once your shop starts receiving orders.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="card-surface p-5">
        <h2 className="font-semibold">Revenue — last 14 days</h2>
        <p className="text-xs text-muted-foreground">Delivered order value per day</p>
        <div className="mt-4 h-64">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={revenueByDay}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="label" fontSize={12} stroke="hsl(var(--muted-foreground))" />
              <YAxis fontSize={12} stroke="hsl(var(--muted-foreground))" />
              <Tooltip
                formatter={(value: number, name) =>
                  name === "revenue" ? formatINR(value) : value
                }
              />
              <Legend />
              <Line type="monotone" dataKey="revenue" stroke="hsl(var(--primary))" strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="orders" stroke="#0ea5e9" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card-surface p-5">
          <h2 className="font-semibold">Orders by status</h2>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={statusBreakdown} dataKey="value" nameKey="name" outerRadius={90} label>
                  {statusBreakdown.map((entry, i) => (
                    <Cell key={entry.name} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card-surface p-5">
          <h2 className="font-semibold">Top services</h2>
          <p className="text-xs text-muted-foreground">By revenue across all non-cancelled orders</p>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={topServices} layout="vertical" margin={{ left: 12 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis type="number" fontSize={12} stroke="hsl(var(--muted-foreground))" />
                <YAxis type="category" dataKey="service" width={110} fontSize={12} stroke="hsl(var(--muted-foreground))" />
                <Tooltip formatter={(value: number) => formatINR(value)} />
                <Bar dataKey="revenue" fill="hsl(var(--primary))" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}

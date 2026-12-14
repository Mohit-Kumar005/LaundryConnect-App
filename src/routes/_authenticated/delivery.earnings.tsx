import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { IndianRupee, PackageCheck, TrendingUp, Wallet } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { DeliveryPage } from "@/components/dashboard/delivery-shared";
import { StatCard } from "@/components/dashboard/DashboardShell";
import { useAuth } from "@/hooks/useAuth";
import { myTasksQuery, type TaskRow } from "@/lib/delivery";
import { formatINR } from "@/lib/roles";

export const Route = createFileRoute("/_authenticated/delivery/earnings")({
  head: () => ({
    meta: [
      { title: "Delivery earnings | LaundryConnect" },
      { name: "description", content: "Track your delivery payouts, completed jobs and daily earnings trend." },
    ],
  }),
  component: DeliveryEarnings,
});

function payoutOf(task: TaskRow): number {
  return Number(task.pickup_fee ?? 0) + Number(task.delivery_fee ?? 0);
}

function dayKey(iso: string): string {
  return iso.slice(0, 10);
}

function DeliveryEarnings() {
  const { user } = useAuth();
  const partnerId = user?.id ?? "";
  const mine = useQuery({ ...myTasksQuery(partnerId), enabled: Boolean(partnerId) });
  const tasks = mine.data ?? [];
  const delivered = tasks.filter((t) => t.status === "DELIVERED");

  const totalPayout = delivered.reduce((n, t) => n + payoutOf(t), 0);
  const paidOut = delivered.filter((t) => t.payout_settled_at).reduce((n, t) => n + payoutOf(t), 0);
  const avgPerJob = delivered.length ? totalPayout / delivered.length : 0;

  const today = new Date().toISOString().slice(0, 10);
  const todayPayout = delivered.filter((t) => dayKey(t.created_at) <= today && t.delivery_date === today).reduce((n, t) => n + payoutOf(t), 0);

  // Last 14 days trend of payouts and completed deliveries.
  const days: { date: string; payout: number; jobs: number }[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    const dayJobs = delivered.filter((t) => (t.delivery_date ?? dayKey(t.created_at)) === key);
    days.push({
      date: key.slice(5),
      payout: dayJobs.reduce((n, t) => n + payoutOf(t), 0),
      jobs: dayJobs.length,
    });
  }

  // Per-shop earnings breakdown.
  const byShop = new Map<string, number>();
  for (const t of delivered) {
    const name = t.vendors?.business_name ?? "Unknown shop";
    byShop.set(name, (byShop.get(name) ?? 0) + payoutOf(t));
  }
  const shopRows = Array.from(byShop.entries())
    .map(([name, payout]) => ({ name, payout }))
    .sort((a, b) => b.payout - a.payout)
    .slice(0, 6);

  return (
    <DeliveryPage title="Earnings">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={Wallet} label="Total payout" value={formatINR(totalPayout)} />
        <StatCard icon={PackageCheck} label="Completed deliveries" value={String(delivered.length)} />
        <StatCard icon={IndianRupee} label="Avg per delivery" value={formatINR(Math.round(avgPerJob))} />
        <StatCard icon={TrendingUp} label="Today's payout" value={formatINR(todayPayout)} />
        <StatCard icon={Wallet} label="Paid out" value={formatINR(paidOut)} />
        <StatCard icon={IndianRupee} label="Still owed" value={formatINR(totalPayout - paidOut)} />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <div className="card-surface p-5">
          <h2 className="font-semibold">Payouts — last 14 days</h2>
          <p className="text-xs text-muted-foreground">Pickup + delivery fees earned each day</p>
          <div className="mt-4 h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={days} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" />
                <YAxis tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" />
                <Tooltip formatter={(value) => formatINR(Number(value))} />
                <Area type="monotone" dataKey="payout" stroke="var(--primary)" fill="var(--primary)" fillOpacity={0.15} strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card-surface p-5">
          <h2 className="font-semibold">Deliveries — last 14 days</h2>
          <p className="text-xs text-muted-foreground">Jobs completed each day</p>
          <div className="mt-4 h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={days} margin={{ top: 4, right: 8, left: -24, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" />
                <Tooltip />
                <Bar dataKey="jobs" fill="var(--primary)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="card-surface mt-4 p-5">
        <h2 className="font-semibold">Earnings by shop</h2>
        <p className="text-xs text-muted-foreground">Where your payouts come from</p>
        {shopRows.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">No completed deliveries yet — claim a job to start earning.</p>
        ) : (
          <div className="mt-4 space-y-3">
            {shopRows.map((row) => (
              <div key={row.name} className="flex items-center justify-between gap-4 text-sm">
                <span className="truncate font-medium">{row.name}</span>
                <span className="shrink-0 font-semibold">{formatINR(row.payout)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </DeliveryPage>
  );
}

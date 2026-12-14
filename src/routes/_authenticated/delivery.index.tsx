import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, IndianRupee, PackageSearch, Route as RouteIcon, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState, StatCard } from "@/components/dashboard/DashboardShell";
import { DeliveryPage, TaskCard } from "@/components/dashboard/delivery-shared";
import { useAuth } from "@/hooks/useAuth";
import { availableTasksQuery, earningsFor, myTasksQuery, DELIVERY_ACTIVE_STATUSES } from "@/lib/delivery";
import { formatINR } from "@/lib/roles";

export const Route = createFileRoute("/_authenticated/delivery/")({
  head: () => ({
    meta: [
      { title: "Delivery partner dashboard | LaundryConnect" },
      { name: "description", content: "Track your assigned pickups, deliveries and payouts." },
    ],
  }),
  component: DeliveryOverview,
});

function DeliveryOverview() {
  const { user } = useAuth();
  const partnerId = user?.id ?? "";
  const mine = useQuery({ ...myTasksQuery(partnerId), enabled: Boolean(partnerId) });
  const pool = useQuery(availableTasksQuery);

  const tasks = mine.data ?? [];
  const active = tasks.filter((t) => DELIVERY_ACTIVE_STATUSES.includes(t.status));
  const pickups = active.filter((t) => t.status === "ACCEPTED");
  const drops = active.filter((t) => t.status === "OUT_FOR_DELIVERY" || t.status === "READY");
  const completed = tasks.filter((t) => t.status === "DELIVERED");

  return (
    <DeliveryPage title="Delivery dashboard">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Assigned pickups" value={pickups.length} icon={Truck} hint="Waiting for collection" />
        <StatCard label="Out for delivery" value={drops.length} icon={RouteIcon} hint="On the way to customers" />
        <StatCard label="Completed" value={completed.length} icon={CheckCircle2} hint="Lifetime tasks" />
        <StatCard label="Earnings" value={formatINR(earningsFor(tasks))} icon={IndianRupee} hint="Pickup + delivery fees" />
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Button asChild>
          <Link to="/delivery/available">
            <PackageSearch className="size-4" />
            {pool.data?.length ? `${pool.data.length} jobs available` : "Find jobs"}
          </Link>
        </Button>
        <Button variant="outline" asChild>
          <Link to="/delivery/tasks">My tasks</Link>
        </Button>
      </div>

      <h2 className="mt-8 text-lg font-semibold">Active tasks</h2>
      <div className="mt-3 space-y-3">
        {mine.isLoading ? <p className="text-sm text-muted-foreground">Loading tasks…</p> : null}
        {!mine.isLoading && active.length === 0 ? (
          <EmptyState
            title="No active tasks"
            body="Claim an available job to start collecting and delivering laundry orders."
            action={
              <Button asChild>
                <Link to="/delivery/available">Browse available jobs</Link>
              </Button>
            }
          />
        ) : null}
        {active.slice(0, 4).map((task) => (
          <TaskCard key={task.id} task={task} />
        ))}
      </div>
    </DeliveryPage>
  );
}

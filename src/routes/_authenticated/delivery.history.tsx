import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { EmptyState } from "@/components/dashboard/DashboardShell";
import { DeliveryPage, TaskCard } from "@/components/dashboard/delivery-shared";
import { useAuth } from "@/hooks/useAuth";
import { earningsFor, myTasksQuery } from "@/lib/delivery";
import { formatINR } from "@/lib/roles";

export const Route = createFileRoute("/_authenticated/delivery/history")({
  head: () => ({
    meta: [
      { title: "Delivery history | LaundryConnect" },
      { name: "description", content: "Every job you have completed, with payouts earned." },
    ],
  }),
  component: DeliveryHistory,
});

function DeliveryHistory() {
  const { user } = useAuth();
  const partnerId = user?.id ?? "";
  const mine = useQuery({ ...myTasksQuery(partnerId), enabled: Boolean(partnerId) });
  const done = (mine.data ?? []).filter((t) => t.status === "DELIVERED" || t.status === "CANCELLED");

  return (
    <DeliveryPage title="History">
      <p className="text-sm text-muted-foreground">
        Completed jobs · total payout {formatINR(earningsFor(mine.data ?? []))}
      </p>
      <div className="mt-6 space-y-3">
        {mine.isLoading ? <p className="text-sm text-muted-foreground">Loading history…</p> : null}
        {!mine.isLoading && done.length === 0 ? (
          <EmptyState title="No completed jobs yet" body="Finished deliveries and their payouts will be listed here." />
        ) : null}
        {done.map((task) => (
          <TaskCard key={task.id} task={task} />
        ))}
      </div>
    </DeliveryPage>
  );
}

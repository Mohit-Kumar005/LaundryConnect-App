import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/dashboard/DashboardShell";
import { DeliveryPage, TaskCard } from "@/components/dashboard/delivery-shared";
import { useAuth } from "@/hooks/useAuth";
import { advanceTask, DELIVERY_ACTIVE_STATUSES, DELIVERY_NEXT_STATUS, myTasksQuery } from "@/lib/delivery";
import { ORDER_STATUS_LABELS } from "@/lib/orders";

export const Route = createFileRoute("/_authenticated/delivery/tasks")({
  head: () => ({
    meta: [
      { title: "My delivery tasks | LaundryConnect" },
      { name: "description", content: "Advance your claimed pickups and deliveries through each stage." },
    ],
  }),
  component: MyTasks,
});

function MyTasks() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const partnerId = user?.id ?? "";
  const mine = useQuery({ ...myTasksQuery(partnerId), enabled: Boolean(partnerId) });
  const [busy, setBusy] = useState<string | null>(null);

  async function advance(orderId: string, status: Parameters<typeof advanceTask>[1]) {
    setBusy(orderId);
    try {
      await advanceTask(orderId, status);
      toast.success(`Updated to ${ORDER_STATUS_LABELS[status]}`);
      await queryClient.invalidateQueries({ queryKey: ["delivery"] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update this task");
    } finally {
      setBusy(null);
    }
  }

  const active = (mine.data ?? []).filter((t) => DELIVERY_ACTIVE_STATUSES.includes(t.status));

  return (
    <DeliveryPage title="My tasks">
      <div className="space-y-3">
        {mine.isLoading ? <p className="text-sm text-muted-foreground">Loading tasks…</p> : null}
        {!mine.isLoading && active.length === 0 ? (
          <EmptyState
            title="Nothing on your route"
            body="Claim a job to see pickup and drop details here."
            action={
              <Button asChild>
                <Link to="/delivery/available">Browse available jobs</Link>
              </Button>
            }
          />
        ) : null}
        {active.map((task) => {
          const next = DELIVERY_NEXT_STATUS[task.status];
          return (
            <TaskCard
              key={task.id}
              task={task}
              action={
                next ? (
                  <Button onClick={() => void advance(task.id, next.status)} disabled={busy === task.id}>
                    {busy === task.id ? "Saving…" : next.label}
                  </Button>
                ) : (
                  <p className="text-sm text-muted-foreground">Waiting on the laundry shop to finish processing.</p>
                )
              }
            />
          );
        })}
      </div>
    </DeliveryPage>
  );
}

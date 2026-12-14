import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/dashboard/DashboardShell";
import { DeliveryPage, TaskCard } from "@/components/dashboard/delivery-shared";
import { useAuth } from "@/hooks/useAuth";
import { availableTasksQuery, claimTask } from "@/lib/delivery";

export const Route = createFileRoute("/_authenticated/delivery/available")({
  head: () => ({
    meta: [
      { title: "Available delivery jobs | LaundryConnect" },
      { name: "description", content: "Claim unassigned laundry pickup and delivery jobs near you." },
    ],
  }),
  component: AvailableJobs,
});

function AvailableJobs() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const pool = useQuery(availableTasksQuery);
  const [busy, setBusy] = useState<string | null>(null);

  async function claim(orderId: string) {
    if (!user) return;
    setBusy(orderId);
    try {
      await claimTask(orderId, user.id);
      toast.success("Job claimed — it's now in your tasks");
      await queryClient.invalidateQueries({ queryKey: ["delivery"] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not claim this job");
    } finally {
      setBusy(null);
    }
  }

  const jobs = pool.data ?? [];

  return (
    <DeliveryPage title="Available jobs">
      <p className="text-sm text-muted-foreground">
        Orders accepted by a laundry shop that no partner has claimed yet. Claiming one assigns it to you.
      </p>

      <div className="mt-6 space-y-3">
        {pool.isLoading ? <p className="text-sm text-muted-foreground">Loading jobs…</p> : null}
        {!pool.isLoading && jobs.length === 0 ? (
          <EmptyState
            title="No open jobs right now"
            body="When vendors accept new orders or mark laundry ready for delivery, those jobs will show up here."
          />
        ) : null}
        {jobs.map((task) => (
          <TaskCard
            key={task.id}
            task={task}
            action={
              <Button onClick={() => void claim(task.id)} disabled={busy === task.id}>
                {busy === task.id ? "Claiming…" : "Claim job"}
              </Button>
            }
          />
        ))}
      </div>
    </DeliveryPage>
  );
}

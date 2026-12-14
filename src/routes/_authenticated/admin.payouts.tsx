import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { ExportCsvButton } from "@/components/admin/ExportCsvButton";
import { exportPayoutsCsv } from "@/lib/exports.functions";
import { EmptyState } from "@/components/dashboard/DashboardShell";
import { AdminPage } from "@/components/dashboard/admin-shared";
import { formatINR } from "@/lib/roles";

export const Route = createFileRoute("/_authenticated/admin/payouts")({
  head: () => ({
    meta: [
      { title: "Delivery payouts | LaundryConnect" },
      { name: "description", content: "Settle what each delivery partner is owed for completed jobs." },
    ],
  }),
  component: AdminPayouts,
});

interface PayoutOrder {
  id: string;
  delivery_partner_id: string;
  pickup_fee: number;
  delivery_fee: number;
  payout_settled_at: string | null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

function AdminPayouts() {
  const qc = useQueryClient();
  const data = useQuery({
    queryKey: ["admin", "payouts"],
    queryFn: async () => {
      const { data: orders, error } = await db
        .from("orders")
        .select("id, delivery_partner_id, pickup_fee, delivery_fee, payout_settled_at")
        .eq("status", "DELIVERED")
        .not("delivery_partner_id", "is", null);
      if (error) throw error;
      const rows = (orders ?? []) as PayoutOrder[];
      const ids = [...new Set(rows.map((r) => r.delivery_partner_id))];
      const { data: profiles } = ids.length
        ? await supabase.from("profiles").select("id, full_name, phone").in("id", ids)
        : { data: [] };
      return ids.map((id) => {
        const mine = rows.filter((r) => r.delivery_partner_id === id);
        const pending = mine.filter((r) => !r.payout_settled_at);
        const fee = (r: PayoutOrder) => Number(r.pickup_fee ?? 0) + Number(r.delivery_fee ?? 0);
        const p = (profiles ?? []).find((x) => x.id === id);
        return {
          id,
          name: p?.full_name || "Delivery partner",
          phone: p?.phone ?? null,
          owed: pending.reduce((n, r) => n + fee(r), 0),
          pendingIds: pending.map((r) => r.id),
          paid: mine.filter((r) => r.payout_settled_at).reduce((n, r) => n + fee(r), 0),
          jobs: mine.length,
        };
      });
    },
  });

  const settle = useMutation({
    mutationFn: async (orderIds: string[]) => {
      const { error } = await db.from("orders").update({ payout_settled_at: new Date().toISOString() }).in("id", orderIds);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Payout recorded");
      void qc.invalidateQueries({ queryKey: ["admin", "payouts"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const partners = data.data ?? [];
  return (
    <AdminPage title="Delivery payouts">
      <div className="mb-4 flex justify-end">
        <ExportCsvButton label="payouts CSV" filename="payouts.csv" fn={exportPayoutsCsv} />
      </div>
      {data.isLoading ? <p className="text-sm text-muted-foreground">Loading payouts…</p> : null}
      {!data.isLoading && partners.length === 0 ? (
        <EmptyState title="No completed deliveries" body="Partners appear here once they deliver an order." />
      ) : null}
      <div className="space-y-2">
        {partners.map((p) => (
          <div key={p.id} className="card-surface flex flex-wrap items-center gap-4 p-4 text-sm">
            <div>
              <p className="font-display font-semibold">{p.name}</p>
              <p className="text-muted-foreground">
                {p.jobs} jobs{p.phone ? ` · ${p.phone}` : ""}
              </p>
            </div>
            <div className="ml-auto text-right">
              <p className="font-semibold">{formatINR(p.owed)} owed</p>
              <p className="text-xs text-muted-foreground">{formatINR(p.paid)} already paid</p>
            </div>
            <Button size="sm" disabled={p.owed === 0 || settle.isPending} onClick={() => settle.mutate(p.pendingIds)}>
              Mark paid
            </Button>
          </div>
        ))}
      </div>
    </AdminPage>
  );
}

import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { EmptyState } from "@/components/dashboard/DashboardShell";
import { ExportCsvButton } from "@/components/admin/ExportCsvButton";
import { exportOrdersCsv } from "@/lib/exports.functions";
import { AdminPage } from "@/components/dashboard/admin-shared";
import { COMMISSION_RATE, adminOrdersQuery } from "@/lib/admin";
import { ORDER_STATUS_LABELS } from "@/lib/orders";
import { formatINR } from "@/lib/roles";

export const Route = createFileRoute("/_authenticated/admin/orders")({
  head: () => ({
    meta: [
      { title: "All orders | LaundryConnect" },
      { name: "description", content: "Every marketplace order with its vendor, status and commission." },
    ],
  }),
  component: AdminOrders,
});

const PAY_STATUSES = ["PENDING", "PAID", "REFUNDED", "FAILED"] as const;
type PayStatus = (typeof PAY_STATUSES)[number];

function AdminOrders() {
  const orders = useQuery(adminOrdersQuery);
  const [search, setSearch] = useState("");
  const queryClient = useQueryClient();
  const payMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: PayStatus }) => {
      const { error } = await supabase.from("orders").update({ payment_status: status }).eq("id", id);
      if (error) throw error;
      return status;
    },
    onSuccess: (status) => {
      toast.success(`Payment marked ${status.toLowerCase()}`);
      void queryClient.invalidateQueries({ queryKey: ["admin", "orders"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const term = search.trim().toLowerCase();
  const rows = (orders.data ?? []).filter(
    (o) =>
      !term ||
      o.order_number.toLowerCase().includes(term) ||
      (o.vendors?.business_name ?? "").toLowerCase().includes(term),
  );

  return (
    <AdminPage title="Orders">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by order number or vendor"
          className="max-w-sm"
        />
        <ExportCsvButton label="orders CSV" filename="orders.csv" fn={exportOrdersCsv} />
      </div>

      <div className="mt-6 space-y-2">
        {orders.isLoading ? <p className="text-sm text-muted-foreground">Loading orders…</p> : null}
        {!orders.isLoading && rows.length === 0 ? (
          <EmptyState title="No orders" body="Orders placed on the marketplace will be listed here." />
        ) : null}
        {rows.map((o) => (
          <div key={o.id} className="card-surface flex flex-wrap items-center gap-3 p-4 text-sm">
            <span className="font-display font-semibold">{o.order_number}</span>
            <Badge variant="secondary">{ORDER_STATUS_LABELS[o.status]}</Badge>
            <span className="text-muted-foreground">{o.vendors?.business_name ?? "—"}</span>
            <span className="text-muted-foreground">{o.payment_method}</span>
            <Select
              value={o.payment_status}
              onValueChange={(v) => payMutation.mutate({ id: o.id, status: v as PayStatus })}
              disabled={payMutation.isPending}
            >
              <SelectTrigger className="h-8 w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PAY_STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <span className="ml-auto text-right">
              <span className="font-medium">{formatINR(Number(o.total_amount))}</span>
              <span className="block text-xs text-muted-foreground">
                commission {formatINR(Number(o.total_amount) * COMMISSION_RATE)}
              </span>
            </span>
          </div>
        ))}
      </div>
    </AdminPage>
  );
}

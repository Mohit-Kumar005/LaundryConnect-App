import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/dashboard/DashboardShell";
import { ExportCsvButton } from "@/components/admin/ExportCsvButton";
import { exportVendorsCsv } from "@/lib/exports.functions";
import { AdminPage } from "@/components/dashboard/admin-shared";
import { adminVendorsQuery, setVendorStatus, VENDOR_STATUS_TONE, type VendorStatus } from "@/lib/admin";
import { formatINR } from "@/lib/roles";

const FILTERS: { key: "PENDING" | "APPROVED" | "ALL"; label: string }[] = [
  { key: "PENDING", label: "Applications" },
  { key: "APPROVED", label: "Approved" },
  { key: "ALL", label: "All" },
];

export const Route = createFileRoute("/_authenticated/admin/vendors")({
  head: () => ({
    meta: [
      { title: "Vendor approvals | LaundryConnect" },
      { name: "description", content: "Approve, reject or suspend laundry shops on the marketplace." },
    ],
  }),
  component: AdminVendors,
});

function AdminVendors() {
  const queryClient = useQueryClient();
  const vendors = useQuery(adminVendorsQuery);
  const [filter, setFilter] = useState<"PENDING" | "APPROVED" | "ALL">("PENDING");
  const [busy, setBusy] = useState<string | null>(null);

  async function update(vendorId: string, status: VendorStatus) {
    setBusy(vendorId);
    try {
      await setVendorStatus(vendorId, status);
      toast.success(`Vendor ${status.toLowerCase()}`);
      await queryClient.invalidateQueries({ queryKey: ["admin"] });
      await queryClient.invalidateQueries({ queryKey: ["vendors"] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update this vendor");
    } finally {
      setBusy(null);
    }
  }

  const rows = (vendors.data ?? []).filter((v) => (filter === "ALL" ? true : v.status === filter));

  return (
    <AdminPage title="Vendors">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <Button key={f.key} size="sm" variant={filter === f.key ? "default" : "outline"} onClick={() => setFilter(f.key)}>
              {f.label}
            </Button>
          ))}
        </div>
        <ExportCsvButton label="shops CSV" filename="shops.csv" fn={exportVendorsCsv} />
      </div>

      <div className="mt-6 space-y-3">
        {vendors.isLoading ? <p className="text-sm text-muted-foreground">Loading vendors…</p> : null}
        {!vendors.isLoading && rows.length === 0 ? (
          <EmptyState title="Nothing here" body="No vendors match this filter right now." />
        ) : null}
        {rows.map((v) => (
          <div key={v.id} className="card-surface p-5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-display font-semibold">{v.business_name}</span>
              <Badge variant={VENDOR_STATUS_TONE[v.status]}>{v.status}</Badge>
              <span className="ml-auto text-sm text-muted-foreground">
                {v.completed_orders} orders · ★ {Number(v.rating).toFixed(1)}
              </span>
            </div>
            <p className="mt-2 text-sm text-muted-foreground">
              {[v.area, v.city].filter(Boolean).join(", ")} · {v.phone ?? "no phone"} · min order{" "}
              {formatINR(Number(v.min_order_amount))} · {v.avg_turnaround_hours}h turnaround
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {v.status !== "APPROVED" ? (
                <Button size="sm" disabled={busy === v.id} onClick={() => void update(v.id, "APPROVED")}>
                  Approve
                </Button>
              ) : null}
              {v.status === "PENDING" ? (
                <Button size="sm" variant="outline" disabled={busy === v.id} onClick={() => void update(v.id, "REJECTED")}>
                  Reject
                </Button>
              ) : null}
              {v.status === "APPROVED" ? (
                <Button size="sm" variant="outline" disabled={busy === v.id} onClick={() => void update(v.id, "SUSPENDED")}>
                  Suspend
                </Button>
              ) : null}
            </div>
          </div>
        ))}
      </div>
    </AdminPage>
  );
}

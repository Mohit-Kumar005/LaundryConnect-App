import type { ReactNode } from "react";
import { CheckCircle2, LayoutDashboard, PackageSearch, Route as RouteIcon, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { DashboardShell, type NavItem } from "@/components/dashboard/DashboardShell";
import { ORDER_STATUS_LABELS } from "@/lib/orders";
import { addressLines, taskKind, type TaskRow } from "@/lib/delivery";
import { formatINR } from "@/lib/roles";
export const DELIVERY_NAV: NavItem[] = [
  { to: "/delivery", label: "Overview", icon: LayoutDashboard },
  { to: "/delivery/available", label: "Available", icon: PackageSearch },
  { to: "/delivery/tasks", label: "My tasks", icon: RouteIcon },
  { to: "/delivery/earnings", label: "Earnings", icon: Wallet },
  { to: "/delivery/history", label: "History", icon: CheckCircle2 },
];

export function DeliveryPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <DashboardShell title={title} role="delivery" nav={DELIVERY_NAV}>
      {children}
    </DashboardShell>
  );
}

export function TaskCard({ task, action }: { task: TaskRow; action?: ReactNode }) {
  const kind = taskKind(task.status);
  return (
    <div className="card-surface p-5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-display font-semibold">{task.order_number}</span>
        <Badge variant="secondary">{ORDER_STATUS_LABELS[task.status]}</Badge>
        {kind === "PICKUP" ? <Badge>Collect from customer</Badge> : null}
        {kind === "DROP" ? <Badge>Deliver to customer</Badge> : null}
        {task.is_express ? <Badge variant="outline">Express</Badge> : null}
        {task.status === "DELIVERED" ? (
          task.payout_settled_at ? (
            <Badge>Paid out {formatINR(Number(task.pickup_fee ?? 0) + Number(task.delivery_fee ?? 0))}</Badge>
          ) : (
            <Badge variant="outline">Payout pending</Badge>
          )
        ) : null}
        <span className="ml-auto text-sm font-medium">{formatINR(Number(task.total_amount))}</span>
      </div>

      <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Laundry shop</p>
          <p className="font-medium">{task.vendors?.business_name ?? "—"}</p>
          <p className="text-muted-foreground">
            {[task.vendors?.address_line, task.vendors?.area, task.vendors?.city].filter(Boolean).join(", ") || "—"}
          </p>
          {task.vendors?.phone ? <p className="text-muted-foreground">{task.vendors.phone}</p> : null}
        </div>
        <div>
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Customer address</p>
          {task.customer ? (
            <p className="font-medium">
              {task.customer.full_name || "Customer"}
              {task.customer.phone ? (
                <a className="ml-2 font-normal text-primary underline" href={`tel:${task.customer.phone}`}>{task.customer.phone}</a>
              ) : null}
            </p>
          ) : null}
          <p className="text-muted-foreground">{addressLines(task.address_snapshot)}</p>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-xs text-muted-foreground">
        <span>
          Pickup {task.pickup_date} · {task.pickup_slot}
        </span>
        {task.delivery_date ? (
          <span>
            Delivery {task.delivery_date} · {task.delivery_slot ?? "—"}
          </span>
        ) : null}
        <span>
          {task.payment_method} · {task.payment_status}
        </span>
      </div>

      {task.notes ? <p className="mt-3 text-sm text-muted-foreground">Note: {task.notes}</p> : null}
      {action ? <div className="mt-4 flex flex-wrap gap-2">{action}</div> : null}
    </div>
  );
}

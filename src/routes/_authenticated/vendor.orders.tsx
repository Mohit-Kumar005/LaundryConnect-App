import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { VendorPage } from "@/components/dashboard/vendor-shared";
import { setOrderStatus, vendorOrdersQuery, VENDOR_NEXT_STATUS, type VendorOrderRow } from "@/lib/vendor";
import { OrderChat } from "@/components/orders/OrderChat";
import { useLanguage } from "@/lib/i18n";
import { ACTIVE_STATUSES, ORDER_STATUS_LABELS, type OrderStatus } from "@/lib/orders";
import { formatINR } from "@/lib/roles";
import { supabase } from "@/integrations/supabase/client";
import { useServerFn } from "@tanstack/react-start";
import { cancelOrderWithRefund } from "@/lib/razorpay.functions";

export const Route = createFileRoute("/_authenticated/vendor/orders")({
  head: () => ({
    meta: [
      { title: "Vendor orders | LaundryConnect" },
      { name: "description", content: "Accept, process and complete laundry orders assigned to your shop." },
      { property: "og:title", content: "Vendor orders | LaundryConnect" },
      { property: "og:description", content: "Accept, process and complete laundry orders assigned to your shop." },
    ],
  }),
  component: VendorOrdersPage,
});

const FILTERS = [
  { key: "active", label: "Active" },
  { key: "pending", label: "New" },
  { key: "done", label: "Completed" },
  { key: "all", label: "All" },
] as const;

function VendorOrdersPage() {
  return <VendorPage title="Orders">{(vendor) => <OrdersBoard vendorId={vendor.id} />}</VendorPage>;
}

function OrdersBoard({ vendorId }: { vendorId: string }) {
  const { t } = useLanguage();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["key"]>("active");
  const queryClient = useQueryClient();
  const { data: orders = [], isLoading } = useQuery(vendorOrdersQuery(vendorId));
  const cancelWithRefund = useServerFn(cancelOrderWithRefund);

  const mutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: OrderStatus }) => {
      if (status === "REJECTED") {
        const res = await cancelWithRefund({ data: { orderId: id, target: "REJECTED" } });
        return { status, refunded: res.refunded };
      }
      await setOrderStatus(id, status);
      return { status, refunded: false };
    },
    onSuccess: (res) => {
      toast.success(
        res.refunded
          ? "Order rejected — refund initiated to the customer's payment method"
          : `Order marked ${ORDER_STATUS_LABELS[res.status].toLowerCase()}`,
      );
      void queryClient.invalidateQueries({ queryKey: ["vendor-orders", vendorId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const visible = orders.filter((o) => {
    if (filter === "pending") return o.status === "PENDING";
    if (filter === "active") return ACTIVE_STATUSES.includes(o.status);
    if (filter === "done") return o.status === "DELIVERED";
    return true;
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <Button key={f.key} size="sm" variant={filter === f.key ? "default" : "outline"} onClick={() => setFilter(f.key)}>
            {f.label}
          </Button>
        ))}
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading orders…</p>
      ) : visible.length === 0 ? (
        <div className="card-surface p-10 text-center text-sm text-muted-foreground">{t("vendorOrders.none")}</div>
      ) : (
        <div className="space-y-4">
          {visible.map((o) => (
            <OrderCard
              key={o.id}
              order={o}
              busy={mutation.isPending}
              onSet={(status) => mutation.mutate({ id: o.id, status })}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function OrderCard({
  order,
  busy,
  onSet,
}: {
  order: VendorOrderRow;
  busy: boolean;
  onSet: (status: OrderStatus) => void;
}) {
  const { t } = useLanguage();
  const next = VENDOR_NEXT_STATUS[order.status] ?? [];
  const addr = order.address_snapshot ?? {};
  const queryClient = useQueryClient();
  const canMarkPaid = order.status === "DELIVERED" && order.payment_status === "PENDING";
  const payMutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("orders").update({ payment_status: "PAID" }).eq("id", order.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(`Payment recorded for ${order.order_number}`);
      void queryClient.invalidateQueries({ queryKey: ["vendor-orders"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <article className="card-surface p-5">
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="font-display font-semibold">{order.order_number}</h3>
        <Badge variant="secondary">{ORDER_STATUS_LABELS[order.status]}</Badge>
        {order.is_express ? <Badge>{t("vendorOrders.express")}</Badge> : null}
        <span className="ml-auto font-semibold">{formatINR(Number(order.total_amount))}</span>
      </div>

      <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <p className="text-muted-foreground">{t("order.pickup")}</p>
          <p>
            {order.pickup_date} · {order.pickup_slot}
          </p>
          <p className="mt-2 text-muted-foreground">{t("order.payment")}</p>
          <p>
            {order.payment_method} · {order.payment_status}
          </p>
        </div>
        <div>
          <p className="text-muted-foreground">{t("vendorOrders.customer")}</p>
          <p>
            {order.customer?.full_name || "—"}
            {order.customer?.phone ? (
              <a className="ml-2 text-primary underline" href={`tel:${order.customer.phone}`}>{order.customer.phone}</a>
            ) : null}
          </p>
          <p className="mt-2 text-muted-foreground">{t("vendorOrders.address")}</p>
          <p>
            {[addr['line1'], addr['line2'], addr['city'], addr['pincode']].filter(Boolean).join(", ") || "—"}
          </p>
        </div>
      </div>

      <ul className="mt-3 rounded-lg bg-secondary/50 p-3 text-sm">
        {order.order_items.map((i) => (
          <li key={i.id} className="flex justify-between gap-3 py-0.5">
            <span>
              {i.item_name} · {i.service_name} × {i.quantity}
            </span>
            <span>{formatINR(Number(i.line_total))}</span>
          </li>
        ))}
      </ul>

      {order.notes ? <p className="mt-3 text-sm text-muted-foreground">{t("vendorOrders.note")}: {order.notes}</p> : null}

      {order.status !== "CANCELLED" && order.status !== "REJECTED" ? (
        <details className="mt-4">
          <summary className="cursor-pointer text-sm font-medium text-primary">{t("chat.withCustomer")}</summary>
          <div className="mt-3">
            <OrderChat orderId={order.id} heading={t("chat.withCustomer")} />
          </div>
        </details>
      ) : null}

      {next.length > 0 || canMarkPaid ? (
        <div className="mt-4 flex flex-wrap gap-2">
          {next.map((s) => (
            <Button
              key={s}
              size="sm"
              disabled={busy}
              variant={s === "REJECTED" || s === "CANCELLED" ? "outline" : "default"}
              onClick={() => onSet(s)}
            >
              {s === "ACCEPTED" ? t("vendorOrders.accept") : s === "REJECTED" ? t("vendorOrders.reject") : `Mark ${ORDER_STATUS_LABELS[s].toLowerCase()}`}
            </Button>
          ))}
          {canMarkPaid ? (
            <Button size="sm" variant="secondary" disabled={payMutation.isPending} onClick={() => payMutation.mutate()}>
              {payMutation.isPending ? t("vendorOrders.saving") : t("vendorOrders.markPaid")}
            </Button>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

import { useEffect } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CheckCircle2, Circle, Printer } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { CUSTOMER_NAV } from "@/lib/nav";
import { formatINR } from "@/lib/roles";
import { orderDetailQuery, ORDER_STATUS_LABELS } from "@/lib/orders";
import { ReviewForm } from "@/components/reviews/ReviewForm";
import { OrderInvoice } from "@/components/orders/OrderInvoice";
import { CancelOrderDialog } from "@/components/orders/CancelOrderDialog";
import { OrderChat } from "@/components/orders/OrderChat";
import { ReorderButton } from "@/components/orders/ReorderButton";
import { useAuth } from "@/hooks/useAuth";
import { useLanguage } from "@/lib/i18n";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/orders/$orderId")({
  head: () => ({
    meta: [
      { title: "Order tracking | LaundryConnect" },
      { name: "description", content: "Follow your laundry order from pickup through wash to delivery." },
    ],
  }),
  component: OrderDetailPage,
});

function OrderDetailPage() {
  const { orderId } = Route.useParams();
  const { data, isLoading } = useQuery(orderDetailQuery(orderId));
  const { user } = useAuth();
  const { t } = useLanguage();
  const queryClient = useQueryClient();

  // Live status: refetch this order whenever the vendor or partner moves it forward.
  useEffect(() => {
    const channel = supabase
      .channel(`order-${orderId}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "orders", filter: `id=eq.${orderId}` },
        () => {
          queryClient.invalidateQueries({ queryKey: ["order", orderId] });
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [orderId, queryClient]);


  const order = data?.order ?? null;
  const address = (order?.address_snapshot ?? {}) as Record<string, string | null>;

  return (
    <DashboardShell title={order ? `Order ${order.order_number}` : "Order"} role="customer" nav={CUSTOMER_NAV}>
      <div className="mb-4 flex items-center justify-between gap-2">
        <Button asChild variant="ghost" size="sm">
          <Link to="/orders">
            <ArrowLeft className="size-4" /> {t("order.allOrders")}
          </Link>
        </Button>
        {order ? (
          <div className="flex flex-wrap items-center gap-2">
            {order.status === "PENDING" || order.status === "ACCEPTED" ? (
              <CancelOrderDialog orderId={order.id} orderNumber={order.order_number} />
            ) : null}
            {(order.status === "DELIVERED" || order.status === "CANCELLED") && order.vendors ? (
              <ReorderButton
                orderId={order.id}
                vendorId={order.vendor_id}
                vendorSlug={order.vendors.slug}
                vendorName={order.vendors.business_name}
              />
            ) : null}
            <Button variant="outline" size="sm" onClick={() => window.print()}>
              <Printer className="size-4" /> {t("order.printInvoice")}
            </Button>
          </div>
        ) : null}
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">{t("order.loadingOrder")}</p>
      ) : !order ? (
        <p className="text-sm text-muted-foreground">{t("order.notFound")}</p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
          <div className="space-y-6">
            <section className="card-surface p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-semibold">{order.vendors?.business_name}</h2>
                  <p className="text-sm text-muted-foreground">
                    {t("order.pickup")} {order.pickup_date} · {order.pickup_slot}
                    {order.delivery_date ? ` · ${t("order.deliveryBy")} ${order.delivery_date}` : ""}
                  </p>
                </div>
                <Badge>{ORDER_STATUS_LABELS[order.status]}</Badge>
              </div>

              <ol className="mt-5 space-y-3">
                {(data?.history ?? []).map((h) => (
                  <li key={h.id} className="flex gap-3 text-sm">
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" />
                    <span>
                      <span className="font-medium">{ORDER_STATUS_LABELS[h.status]}</span>
                      <span className="block text-xs text-muted-foreground">
                        {new Date(h.created_at).toLocaleString()}
                        {h.note ? ` · ${h.note}` : ""}
                      </span>
                    </span>
                  </li>
                ))}
                {order.status !== "DELIVERED" && order.status !== "CANCELLED" ? (
                  <li className="flex gap-3 text-sm text-muted-foreground">
                    <Circle className="mt-0.5 size-4 shrink-0" /> {t("order.awaitingUpdate")}
                  </li>
                ) : null}
              </ol>

              {order.status === "CANCELLED" && order.cancellation_reason ? (
                <p className="mt-4 rounded-md border border-border bg-muted/40 p-3 text-sm text-muted-foreground">
                  <span className="font-medium text-foreground">{t("order.cancellationReason")}: </span>
                  {order.cancellation_reason}
                </p>
              ) : null}
            </section>

            <section className="card-surface p-5">
              <h2 className="font-semibold">{t("order.items")}</h2>
              <ul className="mt-4 space-y-2 text-sm">
                {(data?.items ?? []).map((i) => (
                  <li key={i.id} className="flex justify-between gap-3">
                    <span className="text-muted-foreground">
                      {i.item_name} · {i.service_name} × {i.quantity}
                    </span>
                    <span className="font-medium">{formatINR(Number(i.line_total))}</span>
                  </li>
                ))}
              </ul>
            </section>

            {order.status !== "CANCELLED" && order.status !== "REJECTED" ? (
              <OrderChat orderId={order.id} heading={`${t("chat.withShop")} — ${order.vendors?.business_name ?? ""}`} />
            ) : null}

            {order.status === "DELIVERED" && user ? (
              <ReviewForm
                orderId={order.id}
                vendorId={order.vendor_id}
                customerId={user.id}
                vendorName={order.vendors?.business_name ?? "this shop"}
              />
            ) : null}
          </div>

          <aside className="space-y-6">
            <div className="card-surface p-5 text-sm">
              <h2 className="font-semibold">{t("order.payment")}</h2>
              <dl className="mt-3 space-y-1 text-muted-foreground">
                <Row label="Items" value={formatINR(Number(order.items_total))} />
                <Row label="Pickup" value={formatINR(Number(order.pickup_fee))} />
                <Row label="Delivery" value={formatINR(Number(order.delivery_fee))} />
                {Number(order.express_fee) > 0 ? (
                  <Row label="Express" value={formatINR(Number(order.express_fee))} />
                ) : null}
                {Number(order.discount_amount) > 0 ? (
                  <Row label="Coupon discount" value={`−${formatINR(Number(order.discount_amount))}`} />
                ) : null}
              </dl>
              <div className="mt-2 flex justify-between border-t border-border pt-2 font-semibold">
                <span>{t("order.total")}</span>
                <span>{formatINR(Number(order.total_amount))}</span>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                {order.payment_method === "COD" ? t("order.codLabel") : t("order.onlineLabel")} · {order.payment_status}
              </p>
            </div>

            <div className="card-surface p-5 text-sm">
              <h2 className="font-semibold">{t("order.pickupAddress")}</h2>
              <p className="mt-2 text-muted-foreground">
                {address["label"]}
                <br />
                {address["line1"]}
                {address["line2"] ? `, ${address["line2"]}` : ""}
                <br />
                {address["city"]} {address["pincode"]}
              </p>
            </div>
          </aside>
        </div>
      )}
      {order && data ? <OrderInvoice order={order} items={data.items} /> : null}
    </DashboardShell>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

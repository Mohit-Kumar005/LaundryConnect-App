/**
 * Server-only order email dispatcher. Loads the order, respects the
 * recipient's email preference, and sends the matching template with an
 * idempotency key so retries and double triggers never duplicate an email.
 * Email failures are logged, never thrown — they must not break order flows.
 */
import { sendTemplateEmail } from "./email-templates/send-email";

export type OrderEmailEvent =
  | "order_placed"
  | "order_accepted"
  | "order_rejected"
  | "picked_up"
  | "ready"
  | "out_for_delivery"
  | "delivered"
  | "cancelled"
  | "payment_confirmed";

const inr = (n: number) =>
  `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export async function sendOrderEmail(orderId: string, event: OrderEmailEvent): Promise<void> {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: order } = await supabaseAdmin
      .from("orders")
      .select(
        "id, order_number, status, customer_id, vendor_id, total_amount, payment_method, payment_status, pickup_date, delivery_date, cancellation_reason, order_items(item_name, service_name, quantity, line_total)",
      )
      .eq("id", orderId)
      .maybeSingle();
    if (!order) return;

    const [{ data: profile }, { data: vendor }, { data: authUser }] = await Promise.all([
      supabaseAdmin.from("profiles").select("full_name, email_notifications").eq("id", order.customer_id).maybeSingle(),
      supabaseAdmin.from("vendors").select("business_name").eq("id", order.vendor_id).maybeSingle(),
      supabaseAdmin.auth.admin.getUserById(order.customer_id),
    ]);

    const to = authUser?.user?.email;
    if (!to) return;
    if (profile && profile.email_notifications === false) return;

    const items = (order.order_items ?? []) as {
      item_name: string;
      service_name: string;
      quantity: number;
      line_total: number;
    }[];

    const result = await sendTemplateEmail("order-status", to, {
      idempotencyKey: `order-${orderId}-${event}`,
      templateData: {
        event,
        customerName: profile?.full_name ?? "",
        orderNumber: order.order_number,
        shopName: vendor?.business_name ?? "",
        total: inr(Number(order.total_amount)),
        paymentLabel:
          order.payment_method === "ONLINE"
            ? order.payment_status === "PAID"
              ? "Paid online"
              : order.payment_status === "REFUNDED"
                ? "Refunded"
                : "Online payment pending"
            : "Cash on delivery",
        pickupDate: order.pickup_date,
        deliveryDate: order.delivery_date,
        cancellationReason: order.cancellation_reason ?? undefined,
        items: items.map((i) => ({
          name: `${i.item_name} — ${i.service_name}`,
          quantity: i.quantity,
          lineTotal: inr(Number(i.line_total)),
        })),
      },
    });
    if (!result.sent) {
      console.warn(`[email] order ${orderId} ${event} not sent: ${result.reason}`);
    }
  } catch (err) {
    console.error(`[email] order ${orderId} ${event} failed:`, err);
  }
}

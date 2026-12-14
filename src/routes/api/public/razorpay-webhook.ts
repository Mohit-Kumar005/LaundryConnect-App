import { createFileRoute } from "@tanstack/react-router";
import { createHmac, timingSafeEqual } from "crypto";

/**
 * Razorpay webhook receiver. Verifies the X-Razorpay-Signature header against
 * RAZORPAY_WEBHOOK_SECRET, then marks orders PAID on payment.captured.
 * Configure the webhook URL in the Razorpay dashboard:
 *   https://<your-site>/api/public/razorpay-webhook
 */
export const Route = createFileRoute("/api/public/razorpay-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env["RAZORPAY_WEBHOOK_SECRET"];
        if (!secret) return new Response("Webhook not configured", { status: 503 });

        const signature = request.headers.get("x-razorpay-signature");
        const body = await request.text();
        const expected = createHmac("sha256", secret).update(body).digest("hex");
        const a = Buffer.from(expected);
        const b = Buffer.from(signature ?? "");
        if (a.length !== b.length || !timingSafeEqual(a, b)) {
          return new Response("Invalid signature", { status: 401 });
        }

        const event = JSON.parse(body) as {
          event?: string;
          payload?: {
            payment?: { entity?: { id?: string; notes?: { order_id?: string } } };
            refund?: { entity?: { id?: string; payment_id?: string; status?: string } };
          };
        };

        if (event.event === "payment.captured") {
          const payment = event.payload?.payment?.entity;
          const orderId = payment?.notes?.order_id;
          if (orderId && payment?.id) {
            const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
            const { data: paid } = await supabaseAdmin
              .from("orders")
              .update({ payment_status: "PAID", razorpay_payment_id: payment.id })
              .eq("id", orderId)
              .eq("payment_method", "ONLINE")
              .neq("payment_status", "PAID")
              .select("id");
            if (paid?.length) {
              const { sendOrderEmail } = await import("@/lib/email.server");
              void sendOrderEmail(orderId, "payment_confirmed");
            }
          }
        }

        if (event.event === "refund.processed") {
          const paymentId = event.payload?.refund?.entity?.payment_id;
          if (paymentId) {
            const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
            await supabaseAdmin
              .from("orders")
              .update({ payment_status: "REFUNDED" })
              .eq("razorpay_payment_id", paymentId)
              .neq("payment_status", "REFUNDED");
          }
        }

        return new Response("ok");
      },
    },
  },
});

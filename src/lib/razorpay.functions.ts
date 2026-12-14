import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { createHmac, timingSafeEqual } from "crypto";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const RAZORPAY_API = "https://api.razorpay.com/v1";

function razorpayAuthHeader() {
  const keyId = process.env["RAZORPAY_KEY_ID"];
  const keySecret = process.env["RAZORPAY_KEY_SECRET"];

  if (!keyId || !keySecret) {
    throw new Error(
      "Razorpay keys are missing. Check RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in .env",
    );
  }

  return `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`;
}

/** Creates a Razorpay order for one of the caller's own unpaid ONLINE orders. */
export const createRazorpayOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ orderId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: order, error } = await supabase
      .from("orders")
      .select("id, order_number, total_amount, payment_method, payment_status, customer_id")
      .eq("id", data.orderId)
      .single();
    if (error || !order) throw new Error("Order not found");
    if (order.customer_id !== userId) throw new Error("Not your order");
    if (order.payment_method !== "ONLINE") throw new Error("This order is not set for online payment");
    if (order.payment_status === "PAID") throw new Error("This order is already paid");

    const amountPaise = Math.round(Number(order.total_amount) * 100);
    const res = await fetch(`${RAZORPAY_API}/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: razorpayAuthHeader() },
      body: JSON.stringify({
        amount: amountPaise,
        currency: "INR",
        receipt: order.order_number,
        notes: { order_id: order.id },
      }),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as { error?: { description?: string } } | null;
      throw new Error(body?.error?.description ?? "Could not create the payment order");
    }
    const rpOrder = (await res.json()) as { id: string; amount: number };

    const { error: updateError } = await supabase
      .from("orders")
      .update({ razorpay_order_id: rpOrder.id })
      .eq("id", order.id);
    if (updateError) throw updateError;

    return {
      keyId: process.env["RAZORPAY_KEY_ID"]!,
      razorpayOrderId: rpOrder.id,
      amount: rpOrder.amount,
      currency: "INR",
    };
  });

/** Verifies the Razorpay checkout signature and marks the order PAID. */
export const confirmRazorpayPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        orderId: z.string().uuid(),
        razorpay_order_id: z.string(),
        razorpay_payment_id: z.string(),
        razorpay_signature: z.string(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const expected = createHmac("sha256", process.env["RAZORPAY_KEY_SECRET"]!)
      .update(`${data.razorpay_order_id}|${data.razorpay_payment_id}`)
      .digest("hex");
    const a = Buffer.from(expected);
    const b = Buffer.from(data.razorpay_signature);
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new Error("Payment signature verification failed");
    }

    const { data: order, error } = await supabase
      .from("orders")
      .select("id, customer_id, razorpay_order_id, total_amount, payment_status")
      .eq("id", data.orderId)
      .single();
    if (error || !order) throw new Error("Order not found");
    if (order.customer_id !== userId) throw new Error("Not your order");
    if (order.razorpay_order_id !== data.razorpay_order_id) throw new Error("Payment does not match this order");
    if (order.payment_status === "PAID") return { ok: true }; // already confirmed (e.g. by webhook)

    // Verify the payment with Razorpay itself: it must belong to this order's
    // Razorpay order, be captured/authorized, and match the expected amount.
    const payRes = await fetch(`${RAZORPAY_API}/payments/${data.razorpay_payment_id}`, {
      headers: { Authorization: razorpayAuthHeader() },
    });
    if (!payRes.ok) throw new Error("Could not verify the payment with Razorpay");
    const payment = (await payRes.json()) as {
      order_id?: string;
      amount?: number;
      currency?: string;
      status?: string;
    };
    if (payment.order_id !== data.razorpay_order_id) throw new Error("Payment does not match this order");
    if (payment.status !== "captured") {
      throw new Error("Payment has not been captured yet");
    }
    if (payment.currency !== "INR" || payment.amount !== Math.round(Number(order.total_amount) * 100)) {
      throw new Error("Payment amount does not match the order total");
    }

    const { error: updateError } = await supabase
      .from("orders")
      .update({ payment_status: "PAID", razorpay_payment_id: data.razorpay_payment_id })
      .eq("id", order.id)
      .neq("payment_status", "PAID");
    if (updateError) throw updateError;

    const { sendOrderEmail } = await import("./email.server");
    void sendOrderEmail(order.id, "payment_confirmed");

    return { ok: true };
  });

/**
 * Cancels (customer) or rejects (vendor) an order. If the order was paid
 * online, issues a full Razorpay refund first and marks it REFUNDED.
 */
export const cancelOrderWithRefund = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        orderId: z.string().uuid(),
        reason: z.string().max(500).optional(),
        target: z.enum(["CANCELLED", "REJECTED"]),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: order, error } = await supabase
      .from("orders")
      .select("id, order_number, status, customer_id, vendor_id, total_amount, payment_method, payment_status, razorpay_payment_id")
      .eq("id", data.orderId)
      .single();
    if (error || !order) throw new Error("Order not found");

    if (data.target === "CANCELLED") {
      if (order.customer_id !== userId) throw new Error("Not your order");
      if (!["PENDING", "ACCEPTED"].includes(order.status)) {
        throw new Error("This order can no longer be cancelled");
      }
    } else {
      const { data: owns } = await supabase.rpc("owns_vendor", { _vendor_id: order.vendor_id });
      if (!owns) throw new Error("Not your shop's order");
      if (order.status !== "PENDING") throw new Error("Only new orders can be rejected");
    }

    let refunded = false;
    if (order.payment_method === "ONLINE" && order.payment_status === "PAID" && order.razorpay_payment_id) {
      const res = await fetch(`${RAZORPAY_API}/payments/${order.razorpay_payment_id}/refund`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: razorpayAuthHeader() },
        body: JSON.stringify({ amount: Math.round(Number(order.total_amount) * 100) }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: { description?: string } } | null;
        const desc = body?.error?.description ?? "";
        // A previous attempt may have succeeded at Razorpay but failed to save
        // locally — treat "already refunded" as success instead of failing.
        if (!/already been (fully )?refunded|refunded already/i.test(desc)) {
          throw new Error(desc || "Refund failed — the order was not cancelled");
        }
      }
      refunded = true;
    }

    // Caller is authorized above; use the admin client so the refund-related
    // payment_status change is not blocked by row-level policies.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error: updateError, data: updated } = await supabaseAdmin
      .from("orders")
      .update({
        status: data.target,
        cancellation_reason: data.reason ?? null,
        ...(refunded ? { payment_status: "REFUNDED" } : {}),
      })
      .eq("id", order.id)
      .eq("status", order.status) // guard against a concurrent cancel/reject
      .select("id");
    if (updateError) throw updateError;
    if (!updated?.length) throw new Error("This order was already updated — please refresh");

    const { sendOrderEmail } = await import("./email.server");
    void sendOrderEmail(order.id, data.target === "CANCELLED" ? "cancelled" : "order_rejected");

    return { ok: true, refunded };
  });

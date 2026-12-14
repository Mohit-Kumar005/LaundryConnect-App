import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { computeDiscount, couponProblem, type CouponRow } from "./coupons.functions";
import type { OrderEmailEvent } from "./email.server";

// email.server.ts is server-only; load it lazily so client bundles never see it.
async function sendOrderEmail(orderId: string, event: OrderEmailEvent) {
  const mod = await import("./email.server");
  return mod.sendOrderEmail(orderId, event);
}

const placeOrderSchema = z.object({
  vendorId: z.string().uuid(),
  addressId: z.string().uuid(),
  lines: z
    .array(
      z.object({
        priceId: z.string().uuid(),
        quantity: z.number().int().min(1).max(99),
      }),
    )
    .min(1)
    .max(50),
  pickupDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  pickupSlot: z.string().min(1).max(50),
  isExpress: z.boolean(),
  paymentMethod: z.enum(["COD", "ONLINE"]),
  notes: z.string().max(500).optional(),
  couponCode: z.string().trim().min(3).max(32).optional(),
});

/**
 * Places an order with all money computed server-side: unit prices come from
 * the vendor's stored rate card, fees from the vendor row, and any coupon is
 * re-validated and redeemed atomically. The browser cannot influence totals.
 */
export const placeOrderFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => placeOrderSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Address must belong to the caller (RLS also enforces, this gives a clean error).
    const { data: address, error: addrError } = await supabase
      .from("addresses")
      .select("id, user_id, label, line1, line2, city, state, pincode")
      .eq("id", data.addressId)
      .maybeSingle();
    if (addrError) throw addrError;
    if (!address || address.user_id !== userId) throw new Error("Address not found");

    // Vendor + fees from the database.
    const { data: vendor, error: vendorError } = await supabase
      .from("vendors")
      .select("id, status, pickup_fee, delivery_fee, express_fee, avg_turnaround_hours, express_available, min_order_amount")
      .eq("id", data.vendorId)
      .maybeSingle();
    if (vendorError) throw vendorError;
    if (!vendor || vendor.status !== "APPROVED") throw new Error("This shop is not available");
    if (data.isExpress && !vendor.express_available) throw new Error("Express service is not offered by this shop");

    // Shop availability: weekly off days and holidays are enforced server-side.
    const { data: isOpen, error: openError } = await supabase.rpc("vendor_is_open", {
      _vendor_id: data.vendorId,
      _date: data.pickupDate,
    });
    if (openError) throw openError;
    if (!isOpen) throw new Error("This shop is closed on the selected pickup date — choose another date");

    // Prices from the vendor's rate card — never from the request.
    const priceIds = data.lines.map((l) => l.priceId);
    const { data: prices, error: pricesError } = await supabase
      .from("vendor_prices")
      .select("id, price, is_active, clothing_item_id, service_id, clothing_items(name), services(name)")
      .eq("vendor_id", data.vendorId)
      .in("id", priceIds);
    if (pricesError) throw pricesError;
    const priceMap = new Map(
      ((prices ?? []) as unknown as {
        id: string;
        price: number;
        is_active: boolean;
        clothing_item_id: string;
        service_id: string;
        clothing_items: { name: string } | null;
        services: { name: string } | null;
      }[]).map((p) => [p.id, p]),
    );
    const lines = data.lines.map((l) => {
      const p = priceMap.get(l.priceId);
      if (!p || !p.is_active) throw new Error("One of the selected services is no longer available");
      return {
        priceId: l.priceId,
        clothingItemId: p.clothing_item_id,
        serviceId: p.service_id,
        quantity: l.quantity,
        unitPrice: Number(p.price),
        itemName: p.clothing_items?.name ?? "Item",
        serviceName: p.services?.name ?? "Service",
      };
    });

    const itemsTotal = lines.reduce((n, l) => n + l.quantity * l.unitPrice, 0);
    if (itemsTotal < Number(vendor.min_order_amount))
      throw new Error(`This shop has a minimum order of ₹${Number(vendor.min_order_amount)}`);

    // Coupon: re-validate every rule, then redeem atomically (usage-limit safe).
    let couponId: string | null = null;
    let discount = 0;
    if (data.couponCode) {
      const { data: coupon, error: couponError } = await supabaseAdmin
        .from("coupons")
        .select("id, code, type, value, min_order_amount, max_discount, expires_at, usage_limit, used_count, vendor_id, is_active")
        .ilike("code", data.couponCode)
        .maybeSingle();
      if (couponError) throw couponError;
      if (!coupon) throw new Error("Invalid coupon code");
      const row = coupon as unknown as CouponRow;
      const problem = couponProblem(row, { vendorId: data.vendorId, itemsTotal });
      if (problem) throw new Error(problem);
      const { data: authData, error: authError } = await supabase.auth.getUser();

      console.log("[Coupon debug] Authenticated user:", authData.user?.id);
      console.log("[Coupon debug] Auth error:", authError?.message ?? null);
      const { data: redeemed, error: redeemError } = await supabase.rpc("redeem_coupon", {
        _coupon_id: row.id,
      });
      if (redeemError) throw redeemError;
      if (!redeemed) throw new Error("This coupon has just been fully used");
      couponId = row.id;
      discount = computeDiscount(row, itemsTotal);
    }

    const pickupFee = Number(vendor.pickup_fee);
    const deliveryFee = Number(vendor.delivery_fee);
    const expressFee = data.isExpress ? Number(vendor.express_fee) : 0;
    const total = itemsTotal + pickupFee + deliveryFee + expressFee - discount;

    const hours = data.isExpress
      ? Math.max(6, Math.round(Number(vendor.avg_turnaround_hours) / 2))
      : Number(vendor.avg_turnaround_hours);
    const delivery = new Date(`${data.pickupDate}T12:00:00`);
    delivery.setHours(delivery.getHours() + hours);
    const deliveryDate = delivery.toISOString().slice(0, 10);

    const { data: order, error: orderError } = await supabase
      .from("orders")
      .insert({
        customer_id: userId,
        vendor_id: data.vendorId,
        address_id: address.id,
        address_snapshot: {
          label: address.label,
          line1: address.line1,
          line2: address.line2,
          city: address.city,
          state: address.state,
          pincode: address.pincode,
        },
        pickup_date: data.pickupDate,
        pickup_slot: data.pickupSlot,
        delivery_date: deliveryDate,
        delivery_slot: data.pickupSlot,
        is_express: data.isExpress,
        items_total: itemsTotal,
        pickup_fee: pickupFee,
        delivery_fee: deliveryFee,
        express_fee: expressFee,
        discount_amount: discount,
        coupon_id: couponId,
        total_amount: total,
        payment_method: data.paymentMethod,
        notes: data.notes || null,
        status: "PENDING",
      })
      .select("id, order_number")
      .single();
    if (orderError) throw orderError;

    const { error: itemsError } = await supabase.from("order_items").insert(
      lines.map((l) => ({
        order_id: order.id,
        clothing_item_id: l.clothingItemId,
        service_id: l.serviceId,
        item_name: l.itemName,
        service_name: l.serviceName,
        quantity: l.quantity,
        unit_price: l.unitPrice,
        line_total: l.quantity * l.unitPrice,
      })),
    );
    if (itemsError) throw itemsError;

    void sendOrderEmail(order.id, "order_placed");

    return {
      id: order.id as string,
      orderNumber: order.order_number as string,
      total,
      discount,
    };
  });

const STATUS_EMAIL: Record<string, OrderEmailEvent> = {
  ACCEPTED: "order_accepted",
  PICKED_UP: "picked_up",
  READY: "ready",
  OUT_FOR_DELIVERY: "out_for_delivery",
  DELIVERED: "delivered",
};

/**
 * Sends the customer an email after an order status change. Caller must be the
 * shop owner or the assigned delivery partner; the status is re-read from the
 * database, so the email always reflects the real stored state.
 */
export const notifyOrderStatusFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ orderId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: order, error } = await supabase
      .from("orders")
      .select("id, status, vendor_id, delivery_partner_id")
      .eq("id", data.orderId)
      .single();
    if (error || !order) throw new Error("Order not found");

    const { data: owns } = await supabase.rpc("owns_vendor", { _vendor_id: order.vendor_id });
    if (!owns && order.delivery_partner_id !== userId) {
      throw new Error("Not authorized for this order");
    }

    const event = STATUS_EMAIL[order.status as string];
    if (event) await sendOrderEmail(order.id, event);
    return { ok: true };
  });

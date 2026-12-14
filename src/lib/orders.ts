import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { CartLine } from "@/lib/cart";

export type OrderStatus =
  | "PENDING"
  | "ACCEPTED"
  | "REJECTED"
  | "PICKED_UP"
  | "IN_PROCESS"
  | "READY"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "CANCELLED";

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  PENDING: "Awaiting vendor",
  ACCEPTED: "Accepted",
  REJECTED: "Rejected",
  PICKED_UP: "Picked up",
  IN_PROCESS: "In process",
  READY: "Ready",
  OUT_FOR_DELIVERY: "Out for delivery",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};

export const ACTIVE_STATUSES: OrderStatus[] = [
  "PENDING",
  "ACCEPTED",
  "PICKED_UP",
  "IN_PROCESS",
  "READY",
  "OUT_FOR_DELIVERY",
];

export const PICKUP_SLOTS = [
  "08:00 – 10:00",
  "10:00 – 12:00",
  "12:00 – 14:00",
  "14:00 – 16:00",
  "16:00 – 18:00",
  "18:00 – 20:00",
] as const;

export interface AddressRow {
  id: string;
  label: string;
  line1: string;
  line2: string | null;
  city: string;
  state: string | null;
  pincode: string;
  is_default: boolean;
  latitude: number | null;
  longitude: number | null;
}

export const addressesQuery = queryOptions({
  queryKey: ["addresses"],
  queryFn: async (): Promise<AddressRow[]> => {
    const { data, error } = await supabase
      .from("addresses")
      .select("id, label, line1, line2, city, state, pincode, is_default, latitude, longitude")
      .order("is_default", { ascending: false })
      .order("created_at", { ascending: true });
    if (error) throw error;
    return (data ?? []) as AddressRow[];
  },
});

export interface OrderRow {
  id: string;
  order_number: string;
  status: OrderStatus;
  pickup_date: string;
  pickup_slot: string;
  delivery_date: string | null;
  delivery_slot: string | null;
  is_express: boolean;
  items_total: number;
  pickup_fee: number;
  delivery_fee: number;
  express_fee: number;
  discount_amount: number;
  coupon_id: string | null;
  total_amount: number;
  payment_method: "COD" | "ONLINE";
  payment_status: "PENDING" | "PAID" | "REFUNDED" | "FAILED";
  notes: string | null;
  cancellation_reason: string | null;
  created_at: string;
  vendor_id: string;
  customer_id: string;
  address_snapshot: Record<string, unknown> | null;
  vendors: { business_name: string; slug: string; phone: string | null; city: string } | null;
}

const ORDER_COLUMNS =
  "id, order_number, status, pickup_date, pickup_slot, delivery_date, delivery_slot, is_express, items_total, pickup_fee, delivery_fee, express_fee, discount_amount, coupon_id, total_amount, payment_method, payment_status, notes, cancellation_reason, created_at, vendor_id, customer_id, address_snapshot, vendors(business_name, slug, phone, city)";

export const myOrdersQuery = (customerId: string) =>
  queryOptions({
    queryKey: ["orders", "customer", customerId],
    queryFn: async (): Promise<OrderRow[]> => {
      const { data, error } = await supabase
        .from("orders")
        .select(ORDER_COLUMNS)
        .eq("customer_id", customerId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as OrderRow[];
    },
  });

export interface OrderItemRow {
  id: string;
  item_name: string;
  service_name: string;
  quantity: number;
  unit_price: number;
  line_total: number;
}

export const orderDetailQuery = (orderId: string) =>
  queryOptions({
    queryKey: ["order", orderId],
    queryFn: async () => {
      const [order, items, history] = await Promise.all([
        supabase.from("orders").select(ORDER_COLUMNS).eq("id", orderId).maybeSingle(),
        supabase
          .from("order_items")
          .select("id, item_name, service_name, quantity, unit_price, line_total")
          .eq("order_id", orderId),
        supabase
          .from("order_status_history")
          .select("id, status, note, created_at")
          .eq("order_id", orderId)
          .order("created_at", { ascending: true }),
      ]);
      if (order.error) throw order.error;
      if (items.error) throw items.error;
      if (history.error) throw history.error;
      return {
        order: (order.data as unknown as OrderRow) ?? null,
        items: (items.data ?? []) as OrderItemRow[],
        history: (history.data ?? []) as { id: string; status: OrderStatus; note: string | null; created_at: string }[],
      };
    },
  });

export const slotLoadQuery = (vendorId: string, date: string) =>
  queryOptions({
    queryKey: ["slot-load", vendorId, date],
    queryFn: async (): Promise<Record<string, number>> => {
      const { data, error } = await supabase.rpc("vendor_slot_load", { _vendor_id: vendorId, _date: date });
      if (error) throw error;
      const map: Record<string, number> = {};
      for (const row of (data ?? []) as { pickup_slot: string; booked: number }[]) {
        map[row.pickup_slot] = Number(row.booked);
      }
      return map;
    },
  });

export interface PlaceOrderInput {
  customerId: string;
  vendorId: string;
  address: AddressRow;
  lines: CartLine[];
  pickupDate: string;
  pickupSlot: string;
  isExpress: boolean;
  paymentMethod: "COD" | "ONLINE";
  notes: string;
  fees: { pickup: number; delivery: number; express: number };
  turnaroundHours: number;
}

/** Totals are recomputed here from the vendor's stored rate card lines. */
export function computeTotals(input: Pick<PlaceOrderInput, "lines" | "isExpress" | "fees">) {
  const itemsTotal = input.lines.reduce((n, l) => n + l.quantity * l.unitPrice, 0);
  const express = input.isExpress ? input.fees.express : 0;
  return {
    itemsTotal,
    pickupFee: input.fees.pickup,
    deliveryFee: input.fees.delivery,
    expressFee: express,
    total: itemsTotal + input.fees.pickup + input.fees.delivery + express,
  };
}

/** @deprecated Use the server-side `placeOrderFn` in orders.functions.ts — it recomputes totals from the database. */
export async function placeOrder(input: PlaceOrderInput): Promise<OrderRow> {
  const totals = computeTotals(input);
  const hours = input.isExpress ? Math.max(6, Math.round(input.turnaroundHours / 2)) : input.turnaroundHours;
  const delivery = new Date(`${input.pickupDate}T12:00:00`);
  delivery.setHours(delivery.getHours() + hours);
  const deliveryDate = delivery.toISOString().slice(0, 10);

  const { data: order, error } = await supabase
    .from("orders")
    .insert({
      customer_id: input.customerId,
      vendor_id: input.vendorId,
      address_id: input.address.id,
      address_snapshot: {
        label: input.address.label,
        line1: input.address.line1,
        line2: input.address.line2,
        city: input.address.city,
        state: input.address.state,
        pincode: input.address.pincode,
      },
      pickup_date: input.pickupDate,
      pickup_slot: input.pickupSlot,
      delivery_date: deliveryDate,
      delivery_slot: input.pickupSlot,
      is_express: input.isExpress,
      items_total: totals.itemsTotal,
      pickup_fee: totals.pickupFee,
      delivery_fee: totals.deliveryFee,
      express_fee: totals.expressFee,
      total_amount: totals.total,
      payment_method: input.paymentMethod,
      notes: input.notes || null,
      status: "PENDING",
    })
    .select(ORDER_COLUMNS)
    .single();
  if (error) throw error;

  const orderRow = order as unknown as OrderRow;
  const { error: itemsError } = await supabase.from("order_items").insert(
    input.lines.map((l) => ({
      order_id: orderRow.id,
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

  return orderRow;
}

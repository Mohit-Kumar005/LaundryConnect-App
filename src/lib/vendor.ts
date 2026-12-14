import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { OrderStatus } from "@/lib/orders";
import type { VendorRow } from "@/lib/queries";
import { notifyOrderStatusFn } from "@/lib/orders.functions";

const VENDOR_COLUMNS =
  "id, business_name, slug, description, city, area, address_line, phone, rating, rating_count, completed_orders, min_order_amount, avg_turnaround_hours, offers_pickup, offers_delivery, express_available, pickup_fee, delivery_fee, express_fee, max_orders_per_day, max_orders_per_slot, opens_at, closes_at, status";

export const myVendorQuery = (ownerId: string) =>
  queryOptions({
    queryKey: ["my-vendor", ownerId],
    queryFn: async (): Promise<VendorRow | null> => {
      const { data, error } = await supabase
        .from("vendors")
        .select(VENDOR_COLUMNS)
        .eq("owner_id", ownerId)
        .maybeSingle();
      if (error) throw error;
      return (data as unknown as VendorRow) ?? null;
    },
  });

export interface VendorOrderRow {
  id: string;
  order_number: string;
  status: OrderStatus;
  pickup_date: string;
  pickup_slot: string;
  delivery_date: string | null;
  is_express: boolean;
  items_total: number;
  total_amount: number;
  payment_method: "COD" | "ONLINE";
  payment_status: "PENDING" | "PAID" | "REFUNDED" | "FAILED";
  notes: string | null;
  created_at: string;
  customer_id: string;
  address_snapshot: Record<string, string | null> | null;
  customer?: { full_name: string; phone: string | null } | null;
  order_items: { id: string; item_name: string; service_name: string; quantity: number; line_total: number }[];
}

export const vendorOrdersQuery = (vendorId: string) =>
  queryOptions({
    queryKey: ["vendor-orders", vendorId],
    queryFn: async (): Promise<VendorOrderRow[]> => {
      const { data, error } = await supabase
        .from("orders")
        .select(
          "id, order_number, status, pickup_date, pickup_slot, delivery_date, is_express, items_total, total_amount, payment_method, payment_status, notes, created_at, customer_id, address_snapshot, order_items(id, item_name, service_name, quantity, line_total)",
        )
        .eq("vendor_id", vendorId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return withCustomers((data ?? []) as unknown as VendorOrderRow[]);
    },
  });

/** Statuses a vendor may move an order to, from its current state. */
export const VENDOR_NEXT_STATUS: Partial<Record<OrderStatus, OrderStatus[]>> = {
  PENDING: ["ACCEPTED", "REJECTED"],
  ACCEPTED: ["PICKED_UP", "CANCELLED"],
  PICKED_UP: ["IN_PROCESS"],
  IN_PROCESS: ["READY"],
  READY: ["OUT_FOR_DELIVERY"],
  OUT_FOR_DELIVERY: ["DELIVERED"],
};

export async function setOrderStatus(orderId: string, status: OrderStatus) {
  const { error } = await supabase
    .from("orders")
    .update(status === "DELIVERED" ? { status, payment_status: "PAID" as const } : { status })
    .eq("id", orderId);
  if (error) throw error;
  // Email the customer about the new status; failures must not affect the update.
  try {
    await notifyOrderStatusFn({ data: { orderId } });
  } catch (err) {
    console.warn("Order status email failed:", err);
  }
}

export async function upsertVendorPrice(input: {
  vendorId: string;
  clothingItemId: string;
  serviceId: string;
  price: number;
  processingHours: number;
  existingId?: string;
}) {
  if (input.existingId) {
    const { error } = await supabase
      .from("vendor_prices")
      .update({ price: input.price, processing_hours: input.processingHours, is_active: true })
      .eq("id", input.existingId);
    if (error) throw error;
    return;
  }
  const { error } = await supabase.from("vendor_prices").insert({
    vendor_id: input.vendorId,
    clothing_item_id: input.clothingItemId,
    service_id: input.serviceId,
    price: input.price,
    processing_hours: input.processingHours,
  });
  if (error) throw error;
}

export async function removeVendorPrice(priceId: string) {
  const { error } = await supabase.from("vendor_prices").update({ is_active: false }).eq("id", priceId);
  if (error) throw error;
}

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
}

export interface VendorProfileInput {
  business_name: string;
  description: string;
  phone: string;
  city: string;
  area: string;
  address_line: string;
  min_order_amount: number;
  avg_turnaround_hours: number;
  pickup_fee: number;
  delivery_fee: number;
  express_fee: number;
  max_orders_per_day: number;
  max_orders_per_slot: number;
  express_available: boolean;
  offers_pickup: boolean;
  offers_delivery: boolean;
}

export async function createVendorShop(ownerId: string, input: VendorProfileInput) {
  const { error } = await supabase.from("vendors").insert({
    ...input,
    owner_id: ownerId,
    slug: `${slugify(input.business_name)}-${Math.random().toString(36).slice(2, 6)}`,
    status: "PENDING",
  });
  if (error) throw error;
}

export async function updateVendorShop(vendorId: string, input: Partial<VendorProfileInput>) {
  const { error } = await supabase.from("vendors").update(input).eq("id", vendorId);
  if (error) throw error;
}

/** Attaches customer name/phone (visible to the shop or assigned courier via RLS). */
export async function withCustomers<T extends { customer_id: string }>(rows: T[]) {
  const ids = [...new Set(rows.map((r) => r.customer_id))];
  if (!ids.length) return rows.map((r) => ({ ...r, customer: null }));
  const { data } = await supabase.from("profiles").select("id, full_name, phone").in("id", ids);
  const map = new Map((data ?? []).map((p) => [p.id, { full_name: p.full_name, phone: p.phone }]));
  return rows.map((r) => ({ ...r, customer: map.get(r.customer_id) ?? null }));
}

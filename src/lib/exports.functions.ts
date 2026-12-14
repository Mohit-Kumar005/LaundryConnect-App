import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { buildCsv, csvDateTime } from "./csv";

const rangeSchema = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

async function requireAdmin(supabase: SupabaseClient<Database>, userId: string) {
  const { data: isAdmin } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (!isAdmin) throw new Error("Forbidden");
}

function inRange(iso: string | null | undefined, from?: string, to?: string): boolean {
  if (!iso) return !from && !to;
  const day = iso.slice(0, 10);
  if (from && day < from) return false;
  if (to && day > to) return false;
  return true;
}

interface ExportOrderRow {
  order_number: string;
  created_at: string;
  status: string;
  payment_method: string;
  payment_status: string;
  items_total: number;
  pickup_fee: number;
  delivery_fee: number;
  express_fee: number;
  discount_amount: number;
  total_amount: number;
  pickup_date: string;
  is_express: boolean;
  vendors: { business_name: string } | null;
}

/** Orders CSV: one row per order, values straight from the database. */
export const exportOrdersCsv = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => rangeSchema.parse(input))
  .handler(async ({ data, context }) => {
    await requireAdmin(context.supabase, context.userId);
    const { data: orders, error } = await context.supabase
      .from("orders")
      .select(
        "order_number, created_at, status, payment_method, payment_status, items_total, pickup_fee, delivery_fee, express_fee, discount_amount, total_amount, pickup_date, is_express, vendors(business_name)",
      )
      .order("created_at", { ascending: false });
    if (error) throw error;
    const rows = ((orders ?? []) as unknown as ExportOrderRow[])
      .filter((o) => inRange(o.created_at, data.from, data.to))
      .map((o) => [
        o.order_number,
        csvDateTime(o.created_at),
        o.vendors?.business_name ?? "",
        o.status,
        o.payment_method,
        o.payment_status,
        o.pickup_date,
        o.is_express ? "yes" : "no",
        o.items_total,
        o.pickup_fee,
        o.delivery_fee,
        o.express_fee,
        o.discount_amount,
        o.total_amount,
      ]);
    return buildCsv(
      [
        "Order", "Placed (UTC)", "Shop", "Status", "Payment method", "Payment status",
        "Pickup date", "Express", "Items (INR)", "Pickup fee (INR)", "Delivery fee (INR)",
        "Express fee (INR)", "Discount (INR)", "Total (INR)",
      ],
      rows,
    );
  });

interface ExportPayoutRow {
  order_number: string;
  created_at: string;
  delivery_partner_id: string;
  pickup_fee: number;
  delivery_fee: number;
  payout_settled_at: string | null;
}

/** Payouts CSV: one row per delivered job with a delivery partner. */
export const exportPayoutsCsv = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => rangeSchema.parse(input))
  .handler(async ({ data, context }) => {
    await requireAdmin(context.supabase, context.userId);
    const { data: orders, error } = await context.supabase
      .from("orders")
      .select("order_number, created_at, delivery_partner_id, pickup_fee, delivery_fee, payout_settled_at")
      .eq("status", "DELIVERED")
      .not("delivery_partner_id", "is", null)
      .order("created_at", { ascending: false });
    if (error) throw error;
    const jobs = ((orders ?? []) as unknown as ExportPayoutRow[]).filter((o) =>
      inRange(o.created_at, data.from, data.to),
    );
    const ids = [...new Set(jobs.map((j) => j.delivery_partner_id))];
    const names = new Map<string, string>();
    if (ids.length) {
      const { data: profiles } = await context.supabase
        .from("profiles")
        .select("id, full_name")
        .in("id", ids);
      for (const p of (profiles ?? []) as { id: string; full_name: string }[]) {
        names.set(p.id, p.full_name);
      }
    }
    const rows = jobs.map((j) => [
      j.order_number,
      csvDateTime(j.created_at),
      names.get(j.delivery_partner_id) ?? "Delivery partner",
      Number(j.pickup_fee ?? 0) + Number(j.delivery_fee ?? 0),
      j.payout_settled_at ? "PAID" : "PENDING",
      csvDateTime(j.payout_settled_at),
    ]);
    return buildCsv(
      ["Order", "Delivered (UTC)", "Delivery partner", "Payout (INR)", "Status", "Settled (UTC)"],
      rows,
    );
  });

interface ExportVendorRow {
  business_name: string;
  city: string;
  area: string | null;
  phone: string | null;
  status: string;
  rating: number;
  rating_count: number;
  completed_orders: number;
  min_order_amount: number;
  avg_turnaround_hours: number;
  created_at: string;
}

/** Shops CSV: one row per vendor. */
export const exportVendorsCsv = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => rangeSchema.parse(input))
  .handler(async ({ data, context }) => {
    await requireAdmin(context.supabase, context.userId);
    const { data: vendors, error } = await context.supabase
      .from("vendors")
      .select(
        "business_name, city, area, phone, status, rating, rating_count, completed_orders, min_order_amount, avg_turnaround_hours, created_at",
      )
      .order("created_at", { ascending: false });
    if (error) throw error;
    const rows = ((vendors ?? []) as unknown as ExportVendorRow[])
      .filter((v) => inRange(v.created_at, data.from, data.to))
      .map((v) => [
        v.business_name,
        v.city,
        v.area ?? "",
        v.phone ?? "",
        v.status,
        v.rating,
        v.rating_count,
        v.completed_orders,
        v.min_order_amount,
        v.avg_turnaround_hours,
        csvDateTime(v.created_at),
      ]);
    return buildCsv(
      [
        "Shop", "City", "Area", "Phone", "Status", "Rating", "Reviews",
        "Completed orders", "Min order (INR)", "Turnaround (h)", "Joined (UTC)",
      ],
      rows,
    );
  });

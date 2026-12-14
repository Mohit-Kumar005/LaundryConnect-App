import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { OrderStatus } from "@/lib/orders";
import type { AppRole } from "@/lib/roles";

export type VendorStatus = "PENDING" | "APPROVED" | "REJECTED" | "SUSPENDED";

export interface AdminVendorRow {
  id: string;
  business_name: string;
  slug: string;
  city: string;
  area: string | null;
  phone: string | null;
  status: VendorStatus;
  rating: number;
  completed_orders: number;
  avg_turnaround_hours: number;
  min_order_amount: number;
  created_at: string;
  owner_id: string | null;
}

export const adminVendorsQuery = queryOptions({
  queryKey: ["admin", "vendors"],
  queryFn: async (): Promise<AdminVendorRow[]> => {
    const { data, error } = await supabase
      .from("vendors")
      .select(
        "id, business_name, slug, city, area, phone, status, rating, completed_orders, avg_turnaround_hours, min_order_amount, created_at, owner_id",
      )
      .order("created_at", { ascending: false });
    if (error) throw error;
    return (data ?? []) as unknown as AdminVendorRow[];
  },
});

export interface AdminOrderRow {
  id: string;
  order_number: string;
  status: OrderStatus;
  total_amount: number;
  items_total: number;
  payment_method: "COD" | "ONLINE";
  payment_status: "PENDING" | "PAID" | "REFUNDED" | "FAILED";
  created_at: string;
  vendor_id: string;
  vendors: { business_name: string } | null;
}

export const adminOrdersQuery = queryOptions({
  queryKey: ["admin", "orders"],
  queryFn: async (): Promise<AdminOrderRow[]> => {
    const { data, error } = await supabase
      .from("orders")
      .select(
        "id, order_number, status, total_amount, items_total, payment_method, payment_status, created_at, vendor_id, vendors(business_name)",
      )
      .order("created_at", { ascending: false });
    if (error) throw error;
    return (data ?? []) as unknown as AdminOrderRow[];
  },
});

export interface AdminUserRow {
  id: string;
  full_name: string;
  phone: string | null;
  is_active: boolean;
  created_at: string;
  roles: AppRole[];
}

export const adminUsersQuery = queryOptions({
  queryKey: ["admin", "users"],
  queryFn: async (): Promise<AdminUserRow[]> => {
    const [profiles, roles] = await Promise.all([
      supabase.from("profiles").select("id, full_name, phone, is_active, created_at").order("created_at", { ascending: false }),
      supabase.from("user_roles").select("user_id, role"),
    ]);
    if (profiles.error) throw profiles.error;
    if (roles.error) throw roles.error;
    const byUser = new Map<string, AppRole[]>();
    for (const row of (roles.data ?? []) as { user_id: string; role: AppRole }[]) {
      byUser.set(row.user_id, [...(byUser.get(row.user_id) ?? []), row.role]);
    }
    return ((profiles.data ?? []) as Omit<AdminUserRow, "roles">[]).map((p) => ({
      ...p,
      roles: byUser.get(p.id) ?? [],
    }));
  },
});

export interface AdminCouponRow {
  id: string;
  code: string;
  type: "PERCENT" | "FIXED";
  value: number;
  min_order_amount: number;
  max_discount: number | null;
  expires_at: string | null;
  usage_limit: number | null;
  used_count: number;
  vendor_id: string | null;
  is_active: boolean;
  created_at: string;
}

export const adminCouponsQuery = queryOptions({
  queryKey: ["admin", "coupons"],
  queryFn: async (): Promise<AdminCouponRow[]> => {
    const { data, error } = await supabase
      .from("coupons")
      .select(
        "id, code, type, value, min_order_amount, max_discount, expires_at, usage_limit, used_count, vendor_id, is_active, created_at",
      )
      .order("created_at", { ascending: false });
    if (error) throw error;
    return (data ?? []) as unknown as AdminCouponRow[];
  },
});

export async function setVendorStatus(vendorId: string, status: VendorStatus) {
  const { error } = await supabase.from("vendors").update({ status }).eq("id", vendorId);
  if (error) throw error;
}

export async function setUserActive(userId: string, isActive: boolean) {
  const { error } = await supabase.from("profiles").update({ is_active: isActive }).eq("id", userId);
  if (error) throw error;
}

/** Platform commission taken on paid orders. */
export const COMMISSION_RATE = 0.12;

export function revenueByDay(orders: AdminOrderRow[], days = 14) {
  const buckets = new Map<string, { date: string; orders: number; gmv: number; commission: number }>();
  const today = new Date();
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    buckets.set(key, { date: key.slice(5), orders: 0, gmv: 0, commission: 0 });
  }
  for (const o of orders) {
    const key = o.created_at.slice(0, 10);
    const bucket = buckets.get(key);
    if (!bucket) continue;
    bucket.orders += 1;
    bucket.gmv += Number(o.total_amount);
    bucket.commission += Number(o.total_amount) * COMMISSION_RATE;
  }
  return [...buckets.values()];
}

export function ordersByStatus(orders: AdminOrderRow[]) {
  const counts = new Map<OrderStatus, number>();
  for (const o of orders) counts.set(o.status, (counts.get(o.status) ?? 0) + 1);
  return [...counts.entries()].map(([status, count]) => ({ status, count }));
}

export const VENDOR_STATUS_TONE: Record<VendorStatus, "default" | "secondary" | "outline" | "destructive"> = {
  PENDING: "outline",
  APPROVED: "default",
  REJECTED: "destructive",
  SUSPENDED: "secondary",
};

import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { OrderStatus } from "@/lib/orders";
import { withCustomers } from "@/lib/vendor";

export interface TaskRow {
  id: string;
  order_number: string;
  status: OrderStatus;
  pickup_date: string;
  pickup_slot: string;
  delivery_date: string | null;
  delivery_slot: string | null;
  is_express: boolean;
  total_amount: number;
  delivery_fee: number;
  pickup_fee: number;
  payment_method: "COD" | "ONLINE";
  payment_status: "PENDING" | "PAID" | "REFUNDED" | "FAILED";
  notes: string | null;
  created_at: string;
  delivery_partner_id: string | null;
  customer_id: string;
  customer?: { full_name: string; phone: string | null } | null;
  payout_settled_at?: string | null;
  address_snapshot: Record<string, string | null> | null;
  vendors: { business_name: string; city: string; area: string | null; address_line: string | null; phone: string | null } | null;
}

const TASK_COLUMNS =
  "id, order_number, status, pickup_date, pickup_slot, delivery_date, delivery_slot, is_express, total_amount, delivery_fee, pickup_fee, payment_method, payment_status, notes, created_at, customer_id, delivery_partner_id, payout_settled_at, address_snapshot, vendors(business_name, city, area, address_line, phone)";

/** Unclaimed jobs any delivery partner may pick up (RLS scopes this to the delivery role). */
export const availableTasksQuery = queryOptions({
  queryKey: ["delivery", "available"],
  queryFn: async (): Promise<TaskRow[]> => {
    const { data, error } = await supabase
      .from("orders")
      .select(TASK_COLUMNS)
      .is("delivery_partner_id", null)
      .in("status", ["ACCEPTED", "READY"])
      .order("pickup_date", { ascending: true });
    if (error) throw error;
    return (data ?? []) as unknown as TaskRow[];
  },
});

export const myTasksQuery = (partnerId: string) =>
  queryOptions({
    queryKey: ["delivery", "mine", partnerId],
    queryFn: async (): Promise<TaskRow[]> => {
      const { data, error } = await supabase
        .from("orders")
        .select(TASK_COLUMNS)
        .eq("delivery_partner_id", partnerId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return withCustomers((data ?? []) as unknown as TaskRow[]);
    },
  });

/** Job kind derived from the order state: collect from customer, or drop at customer. */
export function taskKind(status: OrderStatus): "PICKUP" | "DROP" | "DONE" | "OTHER" {
  if (status === "ACCEPTED") return "PICKUP";
  if (status === "READY") return "DROP";
  if (status === "PICKED_UP" || status === "IN_PROCESS") return "OTHER";
  if (status === "OUT_FOR_DELIVERY") return "DROP";
  if (status === "DELIVERED") return "DONE";
  return "OTHER";
}

/** Next status a delivery partner may set, from the current state. */
export const DELIVERY_NEXT_STATUS: Partial<Record<OrderStatus, { status: OrderStatus; label: string }>> = {
  ACCEPTED: { status: "PICKED_UP", label: "Mark collected" },
  READY: { status: "OUT_FOR_DELIVERY", label: "Start delivery" },
  OUT_FOR_DELIVERY: { status: "DELIVERED", label: "Mark delivered" },
};

export const DELIVERY_ACTIVE_STATUSES: OrderStatus[] = [
  "ACCEPTED",
  "PICKED_UP",
  "IN_PROCESS",
  "READY",
  "OUT_FOR_DELIVERY",
];

export async function claimTask(orderId: string, partnerId: string) {
  const { error } = await supabase
    .from("orders")
    .update({ delivery_partner_id: partnerId })
    .eq("id", orderId)
    .is("delivery_partner_id", null);
  if (error) throw error;
}

export async function advanceTask(orderId: string, status: OrderStatus) {
  const { error } = await supabase
    .from("orders")
    .update(status === "DELIVERED" ? { status, payment_status: "PAID" as const } : { status })
    .eq("id", orderId);
  if (error) throw error;
}

export function addressLines(snapshot: Record<string, string | null> | null): string {
  if (!snapshot) return "Address unavailable";
  return [snapshot["line1"], snapshot["line2"], snapshot["city"], snapshot["pincode"]].filter(Boolean).join(", ");
}

export function earningsFor(tasks: TaskRow[]): number {
  return tasks
    .filter((t) => t.status === "DELIVERED")
    .reduce((n, t) => n + Number(t.pickup_fee ?? 0) + Number(t.delivery_fee ?? 0), 0);
}

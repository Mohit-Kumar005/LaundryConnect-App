import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export interface CouponRow {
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
}

/** Pure discount calculation, shared by validation and order placement. */
export function computeDiscount(coupon: CouponRow, itemsTotal: number): number {
  const raw =
    coupon.type === "PERCENT" ? (itemsTotal * Number(coupon.value)) / 100 : Number(coupon.value);
  const capped = coupon.max_discount != null ? Math.min(raw, Number(coupon.max_discount)) : raw;
  return Math.min(Math.round(capped * 100) / 100, itemsTotal);
}

/** Returns a user-facing reason the coupon cannot be used, or null if valid. */
export function couponProblem(
  coupon: CouponRow,
  opts: { vendorId: string; itemsTotal: number },
): string | null {
  if (!coupon.is_active) return "This coupon is no longer active";
  if (coupon.expires_at && new Date(coupon.expires_at).getTime() < Date.now())
    return "This coupon has expired";
  if (coupon.usage_limit != null && coupon.used_count >= coupon.usage_limit)
    return "This coupon has been fully used";
  if (coupon.vendor_id && coupon.vendor_id !== opts.vendorId)
    return "This coupon is only valid at a specific shop";
  if (opts.itemsTotal < Number(coupon.min_order_amount))
    return `This coupon needs a minimum order of ₹${Number(coupon.min_order_amount)}`;
  return null;
}

const COUPON_COLUMNS =
  "id, code, type, value, min_order_amount, max_discount, expires_at, usage_limit, used_count, vendor_id, is_active";

/**
 * Validates a coupon for the caller's current basket. All rules are checked
 * server-side; the browser only displays the result.
 */
export const validateCoupon = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        code: z.string().trim().min(3).max(32),
        vendorId: z.string().uuid(),
        itemsTotal: z.number().nonnegative(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    // Coupons are admin-managed rows; read them with the service client and
    // return only the fields the caller needs.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: coupon, error } = await supabaseAdmin
      .from("coupons")
      .select(COUPON_COLUMNS)
      .ilike("code", data.code)
      .maybeSingle();
    if (error) throw error;
    if (!coupon) throw new Error("Invalid coupon code");

    const row = coupon as unknown as CouponRow;
    // Check whether this customer has already used this coupon
    const { data: redemption, error: redemptionError } = await supabaseAdmin
      .from("coupon_redemptions")
      .select("id")
      .eq("coupon_id", row.id)
      .eq("user_id", context.userId)
      .maybeSingle();

      if (redemptionError) {
        throw redemptionError;
      }

      if (redemption) {
        throw new Error("You have already used this coupon");
      }
    const problem = couponProblem(row, { vendorId: data.vendorId, itemsTotal: data.itemsTotal });
    if (problem) throw new Error(problem);

    return {
      code: row.code,
      discount: computeDiscount(row, data.itemsTotal),
      type: row.type,
      value: Number(row.value),
    };
  });

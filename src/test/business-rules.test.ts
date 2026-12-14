import { describe, expect, it } from "vitest";
import { COMMISSION_RATE } from "@/lib/admin";
import { computeDiscount, couponProblem, type CouponRow } from "@/lib/coupons.functions";
import { VENDOR_NEXT_STATUS } from "@/lib/vendor";
import { earningsFor, type TaskRow } from "@/lib/delivery";

describe("platform commission", () => {
  it("is exactly 12%", () => {
    expect(COMMISSION_RATE).toBe(0.12);
  });
});

describe("delivery payout", () => {
  it("pays pickup fee + delivery fee per delivered task", () => {
    const tasks = [
      { status: "DELIVERED", pickup_fee: 30, delivery_fee: 40 },
      { status: "DELIVERED", pickup_fee: 25, delivery_fee: 35 },
    ] as unknown as TaskRow[];
    expect(earningsFor(tasks)).toBe(130);
  });

  it("pays nothing for tasks not yet delivered", () => {
    const tasks = [
      { status: "PICKED_UP", pickup_fee: 30, delivery_fee: 40 },
      { status: "CANCELLED", pickup_fee: 30, delivery_fee: 40 },
    ] as unknown as TaskRow[];
    expect(earningsFor(tasks)).toBe(0);
  });

  it("treats missing fees as zero", () => {
    const tasks = [{ status: "DELIVERED", pickup_fee: null, delivery_fee: null }] as unknown as TaskRow[];
    expect(earningsFor(tasks)).toBe(0);
  });
});

const baseCoupon: CouponRow = {
  id: "c1",
  code: "SAVE10",
  type: "PERCENT",
  value: 10,
  min_order_amount: 0,
  max_discount: null,
  expires_at: null,
  usage_limit: null,
  used_count: 0,
  vendor_id: null,
  is_active: true,
};

describe("coupons", () => {
  it("computes a percent discount on the items total", () => {
    expect(computeDiscount(baseCoupon, 500)).toBe(50);
  });

  it("caps a percent discount at max_discount", () => {
    expect(computeDiscount({ ...baseCoupon, max_discount: 30 }, 500)).toBe(30);
  });

  it("never discounts more than the items total", () => {
    expect(computeDiscount({ ...baseCoupon, type: "FLAT", value: 999 }, 200)).toBe(200);
  });

  it("rejects an inactive coupon", () => {
    expect(couponProblem({ ...baseCoupon, is_active: false }, { vendorId: "v1", itemsTotal: 500 })).toMatch(
      /no longer active/,
    );
  });

  it("rejects an expired coupon", () => {
    expect(
      couponProblem({ ...baseCoupon, expires_at: "2020-01-01T00:00:00Z" }, { vendorId: "v1", itemsTotal: 500 }),
    ).toMatch(/expired/);
  });

  it("rejects a fully used coupon", () => {
    expect(
      couponProblem({ ...baseCoupon, usage_limit: 5, used_count: 5 }, { vendorId: "v1", itemsTotal: 500 }),
    ).toMatch(/fully used/);
  });

  it("rejects a coupon scoped to another shop", () => {
    expect(
      couponProblem({ ...baseCoupon, vendor_id: "v2" }, { vendorId: "v1", itemsTotal: 500 }),
    ).toMatch(/specific shop/);
  });

  it("rejects a basket below the minimum order", () => {
    expect(
      couponProblem({ ...baseCoupon, min_order_amount: 300 }, { vendorId: "v1", itemsTotal: 200 }),
    ).toMatch(/minimum order/);
  });

  it("accepts a valid coupon", () => {
    expect(couponProblem(baseCoupon, { vendorId: "v1", itemsTotal: 500 })).toBeNull();
  });
});

describe("order status flow", () => {
  it("only allows the documented vendor transitions", () => {
    expect(VENDOR_NEXT_STATUS).toEqual({
      PENDING: ["ACCEPTED", "REJECTED"],
      ACCEPTED: ["PICKED_UP", "CANCELLED"],
      PICKED_UP: ["IN_PROCESS"],
      IN_PROCESS: ["READY"],
      READY: ["OUT_FOR_DELIVERY"],
      OUT_FOR_DELIVERY: ["DELIVERED"],
    });
  });

  it("has no transitions out of terminal states", () => {
    expect(VENDOR_NEXT_STATUS["DELIVERED" as keyof typeof VENDOR_NEXT_STATUS]).toBeUndefined();
    expect(VENDOR_NEXT_STATUS["CANCELLED" as keyof typeof VENDOR_NEXT_STATUS]).toBeUndefined();
    expect(VENDOR_NEXT_STATUS["REJECTED" as keyof typeof VENDOR_NEXT_STATUS]).toBeUndefined();
  });
});

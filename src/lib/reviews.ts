import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface ReviewRow {
  id: string;
  order_id: string;
  vendor_id: string;
  customer_id: string;
  rating: number;
  comment: string | null;
  vendor_reply: string | null;
  replied_at: string | null;
  created_at: string;
}

const REVIEW_COLUMNS = "id, order_id, vendor_id, customer_id, rating, comment, vendor_reply, replied_at, created_at";

export const vendorReviewsQuery = (vendorId: string) =>
  queryOptions({
    queryKey: ["reviews", "vendor", vendorId],
    queryFn: async (): Promise<ReviewRow[]> => {
      const { data, error } = await supabase
        .from("reviews")
        .select(REVIEW_COLUMNS)
        .eq("vendor_id", vendorId)
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return (data ?? []) as ReviewRow[];
    },
  });

export const orderReviewQuery = (orderId: string) =>
  queryOptions({
    queryKey: ["review", "order", orderId],
    queryFn: async (): Promise<ReviewRow | null> => {
      const { data, error } = await supabase
        .from("reviews")
        .select(REVIEW_COLUMNS)
        .eq("order_id", orderId)
        .maybeSingle();
      if (error) throw error;
      return (data as ReviewRow) ?? null;
    },
  });

export async function submitReview(input: {
  orderId: string;
  vendorId: string;
  customerId: string;
  rating: number;
  comment: string;
  existingId?: string | null;
}) {
  const payload = {
    order_id: input.orderId,
    vendor_id: input.vendorId,
    customer_id: input.customerId,
    rating: input.rating,
    comment: input.comment.trim() || null,
  };
  const query = input.existingId
    ? supabase.from("reviews").update(payload).eq("id", input.existingId)
    : supabase.from("reviews").insert(payload);
  const { error } = await query;
  if (error) throw error;
}

/** Distribution of 5→1 star counts for a review list. */
export function ratingBreakdown(reviews: ReviewRow[]) {
  const buckets = [5, 4, 3, 2, 1].map((star) => ({
    star,
    count: reviews.filter((r) => r.rating === star).length,
  }));
  const total = reviews.length || 1;
  return buckets.map((b) => ({ ...b, pct: Math.round((b.count / total) * 100) }));
}

export async function saveVendorReply(reviewId: string, reply: string) {
  const { error } = await supabase
    .from("reviews")
    .update({ vendor_reply: reply.trim() || null })
    .eq("id", reviewId);
  if (error) throw error;
}

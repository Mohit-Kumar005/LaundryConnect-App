import { StarRating } from "@/components/reviews/StarRating";
import { ratingBreakdown, type ReviewRow } from "@/lib/reviews";

export function ReviewList({ reviews }: { reviews: ReviewRow[] }) {
  if (reviews.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No reviews yet. Customers can rate this shop once their order is delivered.
      </p>
    );
  }

  const average = reviews.reduce((n, r) => n + r.rating, 0) / reviews.length;

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-[160px_1fr] sm:items-center">
        <div className="text-center sm:text-left">
          <p className="text-3xl font-semibold">{average.toFixed(1)}</p>
          <StarRating value={Math.round(average)} size="sm" />
          <p className="mt-1 text-xs text-muted-foreground">{reviews.length} verified reviews</p>
        </div>
        <div className="space-y-1">
          {ratingBreakdown(reviews).map((b) => (
            <div key={b.star} className="flex items-center gap-2 text-xs text-muted-foreground">
              <span className="w-8">{b.star}★</span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-primary" style={{ width: `${b.pct}%` }} />
              </div>
              <span className="w-6 text-right">{b.count}</span>
            </div>
          ))}
        </div>
      </div>

      <ul className="space-y-3">
        {reviews.map((r) => (
          <li key={r.id} className="rounded-lg border border-border p-4">
            <div className="flex items-center justify-between gap-3">
              <StarRating value={r.rating} size="sm" />
              <span className="text-xs text-muted-foreground">
                {new Date(r.created_at).toLocaleDateString()}
              </span>
            </div>
            {r.comment ? <p className="mt-2 text-sm">{r.comment}</p> : null}
            <p className="mt-1 text-xs text-muted-foreground">Verified customer</p>
            {r.vendor_reply ? (
              <div className="mt-3 rounded-md border-l-2 border-primary bg-muted/40 p-3 text-sm">
                <p className="text-xs font-medium text-foreground">Reply from the shop</p>
                <p className="mt-1 text-muted-foreground">{r.vendor_reply}</p>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

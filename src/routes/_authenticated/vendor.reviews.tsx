import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/dashboard/DashboardShell";
import { VendorPage } from "@/components/dashboard/vendor-shared";
import { StarRating } from "@/components/reviews/StarRating";
import { saveVendorReply, vendorReviewsQuery, type ReviewRow } from "@/lib/reviews";

export const Route = createFileRoute("/_authenticated/vendor/reviews")({
  head: () => ({
    meta: [
      { title: "Customer reviews | LaundryConnect" },
      { name: "description", content: "Read what customers say about your shop and reply publicly." },
    ],
  }),
  component: VendorReviewsPage,
});

function VendorReviewsPage() {
  return <VendorPage title="Reviews">{(vendor) => <ReviewsBoard vendorId={vendor.id} />}</VendorPage>;
}

function ReviewsBoard({ vendorId }: { vendorId: string }) {
  const { data = [], isLoading } = useQuery(vendorReviewsQuery(vendorId));
  const unanswered = data.filter((r) => !r.vendor_reply).length;

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading reviews…</p>;
  if (data.length === 0)
    return <EmptyState title="No reviews yet" body="Customers can rate your shop after their order is delivered." />;

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        {data.length} reviews · {unanswered} waiting for a reply
      </p>
      {data.map((r) => (
        <ReviewCard key={r.id} review={r} vendorId={vendorId} />
      ))}
    </div>
  );
}

function ReviewCard({ review, vendorId }: { review: ReviewRow; vendorId: string }) {
  const [editing, setEditing] = useState(!review.vendor_reply);
  const [text, setText] = useState(review.vendor_reply ?? "");
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: (reply: string) => saveVendorReply(review.id, reply),
    onSuccess: (_d, reply) => {
      toast.success(reply.trim() ? "Reply posted" : "Reply removed");
      setEditing(!reply.trim());
      void queryClient.invalidateQueries({ queryKey: ["reviews", "vendor", vendorId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <article className="card-surface p-5 text-sm">
      <div className="flex items-center justify-between gap-3">
        <StarRating value={review.rating} size="sm" />
        <span className="text-xs text-muted-foreground">{new Date(review.created_at).toLocaleDateString()}</span>
      </div>
      <p className="mt-2">{review.comment || <span className="text-muted-foreground">No comment left.</span>}</p>

      {editing ? (
        <div className="mt-4 space-y-2">
          <Textarea
            value={text}
            maxLength={1000}
            rows={3}
            onChange={(e) => setText(e.target.value)}
            placeholder="Thank the customer or address their feedback"
          />
          <div className="flex gap-2">
            <Button size="sm" disabled={mutation.isPending || !text.trim()} onClick={() => mutation.mutate(text)}>
              {mutation.isPending ? "Saving…" : "Post reply"}
            </Button>
            {review.vendor_reply ? (
              <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
                Cancel
              </Button>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="mt-4 rounded-md border-l-2 border-primary bg-muted/40 p-3">
          <div className="flex items-center gap-2">
            <Badge variant="secondary">Your reply</Badge>
            {review.replied_at ? (
              <span className="text-xs text-muted-foreground">{new Date(review.replied_at).toLocaleDateString()}</span>
            ) : null}
          </div>
          <p className="mt-2 text-muted-foreground">{review.vendor_reply}</p>
          <div className="mt-2 flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
              Edit
            </Button>
            <Button size="sm" variant="ghost" disabled={mutation.isPending} onClick={() => { setText(""); mutation.mutate(""); }}>
              Remove
            </Button>
          </div>
        </div>
      )}
    </article>
  );
}

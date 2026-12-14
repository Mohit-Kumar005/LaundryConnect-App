import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { StarRating } from "@/components/reviews/StarRating";
import { orderReviewQuery, submitReview } from "@/lib/reviews";

export function ReviewForm({
  orderId,
  vendorId,
  customerId,
  vendorName,
}: {
  orderId: string;
  vendorId: string;
  customerId: string;
  vendorName: string;
}) {
  const queryClient = useQueryClient();
  const { data: existing } = useQuery(orderReviewQuery(orderId));
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");

  useEffect(() => {
    if (existing) {
      setRating(existing.rating);
      setComment(existing.comment ?? "");
    }
  }, [existing?.id]);

  const mutation = useMutation({
    mutationFn: () =>
      submitReview({
        orderId,
        vendorId,
        customerId,
        rating,
        comment,
        existingId: existing?.id ?? null,
      }),
    onSuccess: () => {
      toast.success(existing ? "Review updated" : "Thanks for rating this shop");
      queryClient.invalidateQueries({ queryKey: ["review", "order", orderId] });
      queryClient.invalidateQueries({ queryKey: ["reviews", "vendor", vendorId] });
      queryClient.invalidateQueries({ queryKey: ["vendors"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <section className="card-surface p-5">
      <h2 className="font-semibold">{existing ? "Your review" : `Rate ${vendorName}`}</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Your rating updates this shop's public score in the marketplace.
      </p>
      <div className="mt-3">
        <StarRating value={rating} onChange={setRating} />
      </div>
      <Textarea
        className="mt-3"
        rows={3}
        placeholder="How was the wash quality, timing and packaging?"
        value={comment}
        onChange={(e) => setComment(e.target.value)}
      />
      <Button
        className="mt-3"
        disabled={rating < 1 || mutation.isPending}
        onClick={() => mutation.mutate()}
      >
        {mutation.isPending ? "Saving…" : existing ? "Update review" : "Submit review"}
      </Button>
    </section>
  );
}

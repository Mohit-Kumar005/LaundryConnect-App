import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useServerFn } from "@tanstack/react-start";
import { cancelOrderWithRefund } from "@/lib/razorpay.functions";

export const CANCEL_REASONS = [
  "Booked by mistake",
  "Pickup slot no longer works",
  "Found a different shop",
  "Price is too high",
  "Other",
] as const;

export function CancelOrderDialog({ orderId, orderNumber }: { orderId: string; orderNumber: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<string>(CANCEL_REASONS[0]);
  const [note, setNote] = useState("");
  const queryClient = useQueryClient();
  const cancelOrder = useServerFn(cancelOrderWithRefund);

  const mutation = useMutation({
    mutationFn: async () => {
      const full = note.trim() ? `${reason} — ${note.trim()}` : reason;
      return cancelOrder({ data: { orderId, reason: full, target: "CANCELLED" } });
    },
    onSuccess: (result) => {
      toast.success(
        result.refunded
          ? `Order ${orderNumber} cancelled — refund initiated to your payment method`
          : `Order ${orderNumber} cancelled`,
      );
      setOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["order", orderId] });
      void queryClient.invalidateQueries({ queryKey: ["orders"] });
    },
    onError: (e: unknown) => {
      toast.error(e instanceof Error ? e.message : "Could not cancel this order");
    },
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <XCircle className="size-4" /> Cancel order
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cancel order {orderNumber}?</DialogTitle>
          <DialogDescription>
            You can only cancel before the clothes are picked up. Tell the shop why so they can free the slot.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="space-y-2">
            <Label>Reason</Label>
            <div className="flex flex-wrap gap-2">
              {CANCEL_REASONS.map((r) => (
                <Button
                  key={r}
                  type="button"
                  size="sm"
                  variant={reason === r ? "default" : "outline"}
                  onClick={() => setReason(r)}
                >
                  {r}
                </Button>
              ))}
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="cancel-note">Anything to add? (optional)</Label>
            <Textarea
              id="cancel-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Share a short note for the shop"
              rows={3}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)} disabled={mutation.isPending}>
            Keep order
          </Button>
          <Button variant="destructive" onClick={() => mutation.mutate()} disabled={mutation.isPending}>
            {mutation.isPending ? "Cancelling…" : "Cancel order"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useCart } from "@/lib/cart";

interface Props {
  orderId: string;
  vendorId: string;
  vendorSlug: string;
  vendorName: string;
}

/** Puts every item from a past order back in the basket at today's prices. */
export function ReorderButton({ orderId, vendorId, vendorSlug, vendorName }: Props) {
  const [busy, setBusy] = useState(false);
  const cart = useCart();
  const navigate = useNavigate();

  const reorder = async () => {
    setBusy(true);
    try {
      const [{ data: items, error: itemsError }, { data: prices, error: pricesError }] = await Promise.all([
        supabase
          .from("order_items")
          .select("clothing_item_id, service_id, item_name, service_name, quantity")
          .eq("order_id", orderId),
        supabase
          .from("vendor_prices")
          .select("id, price, clothing_item_id, service_id")
          .eq("vendor_id", vendorId)
          .eq("is_active", true),
      ]);
      if (itemsError) throw itemsError;
      if (pricesError) throw pricesError;

      cart.setVendor({ id: vendorId, slug: vendorSlug, name: vendorName });

      let added = 0;
      let skipped = 0;
      for (const item of items ?? []) {
        const match = (prices ?? []).find(
          (p) => p.clothing_item_id === item.clothing_item_id && p.service_id === item.service_id,
        );
        if (!match) {
          skipped += 1;
          continue;
        }
        cart.setQuantity(
          {
            priceId: match.id,
            clothingItemId: item.clothing_item_id,
            serviceId: item.service_id,
            itemName: item.item_name,
            serviceName: item.service_name,
            unitPrice: Number(match.price),
          },
          item.quantity,
        );
        added += 1;
      }

      if (added === 0) {
        toast.error("This shop no longer offers those services");
        return;
      }
      toast.success(
        skipped > 0
          ? `${added} item(s) added — ${skipped} no longer available`
          : "Items added back to your basket",
      );
      void navigate({ to: "/vendors/$slug", params: { slug: vendorSlug } });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not repeat this order");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button variant="outline" size="sm" onClick={reorder} disabled={busy}>
      <RotateCcw className="size-4" /> {busy ? "Adding…" : "Order again"}
    </Button>
  );
}

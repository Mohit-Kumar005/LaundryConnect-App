import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { VendorPage } from "@/components/dashboard/vendor-shared";
import { catalogQuery, vendorPricesQuery } from "@/lib/queries";
import { removeVendorPrice, upsertVendorPrice } from "@/lib/vendor";
import { formatINR } from "@/lib/roles";

export const Route = createFileRoute("/_authenticated/vendor/pricing")({
  head: () => ({
    meta: [
      { title: "Rate card | LaundryConnect" },
      { name: "description", content: "Publish and update your per-garment laundry prices and turnaround times." },
      { property: "og:title", content: "Rate card | LaundryConnect" },
      { property: "og:description", content: "Publish and update your per-garment laundry prices and turnaround times." },
    ],
  }),
  component: VendorPricingPage,
});

function VendorPricingPage() {
  return <VendorPage title="Rate card">{(vendor) => <PricingBoard vendorId={vendor.id} />}</VendorPage>;
}

function PricingBoard({ vendorId }: { vendorId: string }) {
  const queryClient = useQueryClient();
  const { data: catalog } = useQuery(catalogQuery);
  const { data: prices = [], isLoading } = useQuery(vendorPricesQuery(vendorId));
  const [serviceId, setServiceId] = useState<string>("");
  const [drafts, setDrafts] = useState<Record<string, { price: string; hours: string }>>({});

  const services = catalog?.services ?? [];
  const items = catalog?.items ?? [];
  const activeService = serviceId || services[0]?.id || "";

  const byKey = useMemo(() => {
    const map = new Map<string, { id: string; price: number; processing_hours: number }>();
    for (const p of prices) map.set(`${p.clothing_item_id}:${p.service_id}`, p);
    return map;
  }, [prices]);

  const save = useMutation({
    mutationFn: (v: { clothingItemId: string; price: number; hours: number; existingId?: string }) =>
      upsertVendorPrice({
        vendorId,
        clothingItemId: v.clothingItemId,
        serviceId: activeService,
        price: v.price,
        processingHours: v.hours,
        ...(v.existingId ? { existingId: v.existingId } : {}),
      }),
    onSuccess: () => {
      toast.success("Price saved");
      void queryClient.invalidateQueries({ queryKey: ["vendor-prices", vendorId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: (id: string) => removeVendorPrice(id),
    onSuccess: () => {
      toast.success("Price removed");
      void queryClient.invalidateQueries({ queryKey: ["vendor-prices", vendorId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading rate card…</p>;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {services.map((s) => (
          <Button
            key={s.id}
            size="sm"
            variant={activeService === s.id ? "default" : "outline"}
            onClick={() => setServiceId(s.id)}
          >
            {s.name}
          </Button>
        ))}
      </div>

      <div className="card-surface divide-y divide-border">
        {items.map((item) => {
          const key = `${item.id}:${activeService}`;
          const existing = byKey.get(key);
          const draft = drafts[key] ?? {
            price: existing ? String(existing.price) : "",
            hours: existing ? String(existing.processing_hours) : "24",
          };
          const setDraft = (patch: Partial<{ price: string; hours: string }>) =>
            setDrafts((d) => ({ ...d, [key]: { ...draft, ...patch } }));

          return (
            <div key={item.id} className="flex flex-wrap items-end gap-3 p-4">
              <div className="min-w-32 flex-1">
                <p className="font-medium">{item.name}</p>
                <p className="text-xs text-muted-foreground">
                  {existing ? `Live at ${formatINR(Number(existing.price))}` : "Not published"}
                </p>
              </div>
              <div className="w-24">
                <Label className="text-xs" htmlFor={`p-${item.id}`}>
                  Price ₹
                </Label>
                <Input
                  id={`p-${item.id}`}
                  inputMode="numeric"
                  value={draft.price}
                  onChange={(e) => setDraft({ price: e.target.value })}
                />
              </div>
              <div className="w-24">
                <Label className="text-xs" htmlFor={`h-${item.id}`}>
                  Hours
                </Label>
                <Input
                  id={`h-${item.id}`}
                  inputMode="numeric"
                  value={draft.hours}
                  onChange={(e) => setDraft({ hours: e.target.value })}
                />
              </div>
              <Button
                size="sm"
                disabled={save.isPending || !draft.price}
                onClick={() => {
                  const price = Number(draft.price);
                  const hours = Number(draft.hours || 24);
                  if (!Number.isFinite(price) || price <= 0) {
                    toast.error("Enter a valid price");
                    return;
                  }
                  save.mutate({
                    clothingItemId: item.id,
                    price,
                    hours: Number.isFinite(hours) && hours > 0 ? hours : 24,
                    ...(existing ? { existingId: existing.id } : {}),
                  });
                }}
              >
                Save
              </Button>
              {existing ? (
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`Remove ${item.name}`}
                  disabled={remove.isPending}
                  onClick={() => remove.mutate(existing.id)}
                >
                  <Trash2 className="size-4" />
                </Button>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

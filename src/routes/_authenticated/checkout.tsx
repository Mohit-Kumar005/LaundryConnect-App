import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CalendarClock, MapPin, Plus, ShoppingBag, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { DashboardShell, EmptyState } from "@/components/dashboard/DashboardShell";
import { CUSTOMER_NAV } from "@/lib/nav";
import { useAuth } from "@/hooks/useAuth";
import { useCart } from "@/lib/cart";
import { formatINR } from "@/lib/roles";
import { vendorBySlugQuery } from "@/lib/queries";
import { supabase } from "@/integrations/supabase/client";
import { useServerFn } from "@tanstack/react-start";
import { createRazorpayOrder, confirmRazorpayPayment } from "@/lib/razorpay.functions";
import { loadRazorpayScript } from "@/lib/razorpay";
import {
  addressesQuery,
  computeTotals,
  PICKUP_SLOTS,
  slotLoadQuery,
  type AddressRow,
} from "@/lib/orders";
import { placeOrderFn } from "@/lib/orders.functions";
import { validateCoupon } from "@/lib/coupons.functions";
import { addressSchema, BLANK_ADDRESS, type AddressFormValues } from "@/lib/validation";
import { LocationPicker, type PickedLocation } from "@/components/map/LocationPicker";

export const Route = createFileRoute("/_authenticated/checkout")({
  head: () => ({
    meta: [
      { title: "Checkout — confirm your laundry pickup | LaundryConnect" },
      { name: "description", content: "Pick an address, choose a pickup slot and confirm your laundry order." },
    ],
  }),
  component: CheckoutPage,
});

function todayPlus(days: number) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function CheckoutPage() {
  const { user } = useAuth();
  const cart = useCart();
  const navigate = useNavigate();
  const createRpOrder = useServerFn(createRazorpayOrder);
  const confirmRpPayment = useServerFn(confirmRazorpayPayment);
  const validateCouponFn = useServerFn(validateCoupon);
  const placeOrderServerFn = useServerFn(placeOrderFn);
  const queryClient = useQueryClient();

  const { data: vendor } = useQuery({
    ...vendorBySlugQuery(cart.vendorSlug ?? ""),
    enabled: Boolean(cart.vendorSlug),
  });
  const { data: addresses } = useQuery(addressesQuery);

  const [addressId, setAddressId] = useState<string>("");
  const [pickupDate, setPickupDate] = useState(todayPlus(1));
  const [pickupSlot, setPickupSlot] = useState<string>("");
  const [isExpress, setIsExpress] = useState(false);
  const [payment, setPayment] = useState<"COD" | "ONLINE">("COD");
  const [notes, setNotes] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [couponInput, setCouponInput] = useState("");
  const [coupon, setCoupon] = useState<{ code: string; discount: number } | null>(null);

  const { data: slotLoad } = useQuery({
    ...slotLoadQuery(cart.vendorId ?? "", pickupDate),
    enabled: Boolean(cart.vendorId && pickupDate),
  });

  // Shop availability: holidays + weekly off days block pickup dates.
  const { data: holidays } = useQuery({
    queryKey: ["vendor-holidays", cart.vendorId],
    enabled: Boolean(cart.vendorId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("vendor_holidays")
        .select("holiday_date")
        .eq("vendor_id", cart.vendorId!);
      if (error) throw error;
      return new Set((data ?? []).map((h) => h.holiday_date as string));
    },
  });
  const closedDates = useMemo(() => {
    const set = new Set<string>([...(holidays ?? [])]);
    const open = new Set(vendor?.working_days ?? [1, 2, 3, 4, 5, 6, 7]);
    for (let i = 0; i <= 14; i += 1) {
      const d = todayPlus(i);
      const isoDow = ((new Date(`${d}T12:00:00`).getDay() + 6) % 7) + 1;
      if (!open.has(isoDow)) set.add(d);
    }
    return set;
  }, [holidays, vendor?.working_days]);
  const pickupClosed = closedDates.has(pickupDate);
  const nextOpenDate = useMemo(() => {
    for (let i = 0; i <= 14; i += 1) {
      const d = todayPlus(i);
      if (!closedDates.has(d)) return d;
    }
    return null;
  }, [closedDates]);

  const selectedAddress = useMemo<AddressRow | null>(() => {
    const list = addresses ?? [];
    return list.find((a) => a.id === addressId) ?? list[0] ?? null;
  }, [addresses, addressId]);

  const fees = {
    pickup: Number(vendor?.pickup_fee ?? 0),
    delivery: Number(vendor?.delivery_fee ?? 0),
    express: Number(vendor?.express_fee ?? 0),
  };
  const totals = computeTotals({ lines: cart.lines, isExpress, fees });
  const discount = coupon?.discount ?? 0;
  const payable = Math.max(0, totals.total - discount);
  const minOrder = Number(vendor?.min_order_amount ?? 0);
  const belowMinimum = totals.itemsTotal < minOrder;

  const createAddress = useMutation({
    mutationFn: async (form: Omit<AddressRow, "id" | "is_default">) => {
      const { data, error } = await supabase
        .from("addresses")
        .insert({ ...form, user_id: user!.id, is_default: (addresses ?? []).length === 0 }) 
        .select("id, label, line1, line2, city, state, pincode, is_default, latitude, longitude")
        .single();
      if (error) throw error;
      return data as AddressRow;
    },
    onSuccess: async (row) => {
      await queryClient.invalidateQueries({ queryKey: ["addresses"] });
      setAddressId(row.id);
      toast.success("Address saved");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const applyCoupon = useMutation({
    mutationFn: () =>
      validateCouponFn({
        data: { code: couponInput.trim(), vendorId: cart.vendorId!, itemsTotal: totals.itemsTotal },
      }),
    onSuccess: (result) => {
      setCoupon(result);
      setFormError(null);
      toast.success(`Coupon ${result.code} applied — you save ${formatINR(result.discount)}`);
    },
    onError: (e: Error) => {
      setCoupon(null);
      toast.error(e.message);
    },
  });

  const submit = useMutation({
    mutationFn: async () => {
      if (!user || !cart.vendorId || !selectedAddress || !vendor) throw new Error("Missing order details");
      if (!pickupSlot) throw new Error("Choose a pickup slot");
      return placeOrderServerFn({
        data: {
          vendorId: cart.vendorId,
          addressId: selectedAddress.id,
          lines: cart.lines.map((l) => ({ priceId: l.priceId, quantity: l.quantity })),
          pickupDate,
          pickupSlot,
          isExpress,
          paymentMethod: payment,
          notes,
          couponCode: coupon?.code,
        },
      });
    },
    onSuccess: async (order) => {
      cart.clear();
      await queryClient.invalidateQueries({ queryKey: ["orders"] });
      toast.success(`Order ${order.orderNumber} placed`);
      const goToOrder = () => navigate({ to: "/orders/$orderId", params: { orderId: order.id } });
      if (payment !== "ONLINE") return goToOrder();
      try {
        await loadRazorpayScript();
        const rp = await createRpOrder({ data: { orderId: order.id } });
        const Rzp = window.Razorpay!;
        new Rzp({
          key: rp.keyId,
          amount: rp.amount,
          currency: rp.currency,
          name: "LaundryConnect",
          description: `Order ${order.orderNumber}`,
          order_id: rp.razorpayOrderId,
          prefill: user?.email ? { email: user.email } : {},
          handler: async (resp) => {
            try {
              await confirmRpPayment({ data: { orderId: order.id, ...resp } });
              toast.success("Payment successful");
            } catch (e) {
              toast.error((e as Error).message);
            }
            await queryClient.invalidateQueries({ queryKey: ["orders"] });
            goToOrder();
          },
          modal: {
            ondismiss: () => {
              toast.info("Payment not completed. You can pay later from your order page.");
              goToOrder();
            },
          },
        }).open();
      } catch (e) {
        toast.error((e as Error).message);
        goToOrder();
      }
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (cart.lines.length === 0) {
    return (
      <DashboardShell title="Checkout" role="customer" nav={CUSTOMER_NAV}>
        <EmptyState
          title="Your basket is empty"
          body="Pick a vendor and add garments from their rate card to start an order."
          action={
            <Button asChild>
              <Link to="/vendors">Browse vendors</Link>
            </Button>
          }
        />
      </DashboardShell>
    );
  }

  return (
    <DashboardShell title="Checkout" role="customer" nav={CUSTOMER_NAV}>
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <section className="card-surface p-5">
            <h2 className="flex items-center gap-2 font-semibold">
              <MapPin className="size-4 text-primary" /> Pickup address
            </h2>
            <div className="mt-4 space-y-2">
              {(addresses ?? []).map((a) => (
                <label
                  key={a.id}
                  className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm ${
                    selectedAddress?.id === a.id ? "border-primary bg-secondary" : "border-border"
                  }`}
                >
                  <input
                    type="radio"
                    name="address"
                    className="mt-1"
                    checked={selectedAddress?.id === a.id}
                    onChange={() => setAddressId(a.id)}
                  />
                  <span>
                    <span className="font-medium">{a.label}</span>
                    <span className="block text-muted-foreground">
                      {a.line1}
                      {a.line2 ? `, ${a.line2}` : ""}, {a.city} {a.pincode}
                    </span>
                  </span>
                </label>
              ))}
            </div>
            <AddressForm onSubmit={(f) => createAddress.mutate(f)} pending={createAddress.isPending} />
          </section>

          <section className="card-surface p-5">
            <h2 className="flex items-center gap-2 font-semibold">
              <CalendarClock className="size-4 text-primary" /> Pickup slot
            </h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="pickup-date">Date</Label>
                <Input
                  id="pickup-date"
                  type="date"
                  min={todayPlus(0)}
                  max={todayPlus(14)}
                  value={pickupDate}
                  onChange={(e) => {
                    setPickupDate(e.target.value);
                    setPickupSlot("");
                  }}
                />
                {pickupClosed ? (
                  <p className="mt-2 text-xs text-destructive">
                    This shop is closed on {pickupDate}.
                    {nextOpenDate ? (
                      <>
                        {" "}
                        <button
                          type="button"
                          className="font-medium underline"
                          onClick={() => {
                            setPickupDate(nextOpenDate);
                            setPickupSlot("");
                          }}
                        >
                          Use {nextOpenDate} instead
                        </button>
                      </>
                    ) : null}
                  </p>
                ) : null}
              </div>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {PICKUP_SLOTS.map((slot) => {
                const capacity = Number(vendor?.max_orders_per_slot ?? 5);
                const booked = slotLoad?.[slot] ?? 0;
                const full = booked >= capacity;
                return (
                  <button
                    key={slot}
                    type="button"
                    disabled={full}
                    onClick={() => setPickupSlot(slot)}
                    className={`rounded-lg border p-3 text-left text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                      pickupSlot === slot ? "border-primary bg-secondary" : "border-border hover:bg-secondary"
                    }`}
                  >
                    <span className="font-medium">{slot}</span>
                    <span className="block text-xs text-muted-foreground">
                      {full ? "Slot full" : `${capacity - booked} spots left`}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="card-surface p-5">
            <h2 className="font-semibold">Options</h2>
            <div className="mt-4 flex items-center justify-between gap-4 rounded-lg border border-border p-3">
              <div>
                <p className="flex items-center gap-2 text-sm font-medium">
                  <Zap className="size-4 text-warning" /> Express turnaround
                </p>
                <p className="text-xs text-muted-foreground">
                  Roughly half the usual {vendor?.avg_turnaround_hours ?? 24}h, +{formatINR(fees.express)}
                </p>
              </div>
              <Switch
                checked={isExpress}
                onCheckedChange={setIsExpress}
                disabled={!vendor?.express_available}
                aria-label="Express turnaround"
              />
            </div>

            <div className="mt-4">
              <Label>Payment method</Label>
              <RadioGroup
                className="mt-2 grid gap-2 sm:grid-cols-2"
                value={payment}
                onValueChange={(v) => setPayment(v as "COD" | "ONLINE")}
              >
                <label className="flex items-center gap-2 rounded-lg border border-border p-3 text-sm">
                  <RadioGroupItem value="COD" /> Cash on delivery
                </label>
                <label className="flex items-center gap-2 rounded-lg border border-border p-3 text-sm">
                  <RadioGroupItem value="ONLINE" /> Pay online now (UPI, card, netbanking)
                </label>
              </RadioGroup>
            </div>

            <div className="mt-4">
              <Label htmlFor="notes">Notes for the vendor</Label>
              <Textarea
                id="notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Gate code, fabric care instructions, preferred contact time…"
              />
            </div>
          </section>
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="card-surface p-5">
            <h2 className="flex items-center gap-2 font-semibold">
              <ShoppingBag className="size-4 text-primary" /> {cart.vendorName}
            </h2>
            <ul className="mt-4 space-y-2 text-sm">
              {cart.lines.map((l) => (
                <li key={l.priceId} className="flex justify-between gap-3">
                  <span className="text-muted-foreground">
                    {l.itemName} · {l.serviceName} × {l.quantity}
                  </span>
                  <span className="font-medium">{formatINR(l.quantity * l.unitPrice)}</span>
                </li>
              ))}
            </ul>
            <div className="mt-4 border-t border-border pt-4">
              <Label htmlFor="coupon">Coupon code</Label>
              {coupon ? (
                <div className="mt-2 flex items-center justify-between rounded-lg border border-primary/40 bg-secondary px-3 py-2 text-sm">
                  <span className="font-medium text-primary">{coupon.code} applied</span>
                  <button
                    type="button"
                    className="text-xs text-muted-foreground underline"
                    onClick={() => {
                      setCoupon(null);
                      setCouponInput("");
                    }}
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <div className="mt-2 flex gap-2">
                  <Input
                    id="coupon"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    placeholder="e.g. WELCOME10"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    disabled={couponInput.trim().length < 3 || applyCoupon.isPending || !cart.vendorId}
                    onClick={() => applyCoupon.mutate()}
                  >
                    {applyCoupon.isPending ? "Checking…" : "Apply"}
                  </Button>
                </div>
              )}
            </div>
            <dl className="mt-4 space-y-1 border-t border-border pt-4 text-sm">
              <Line label="Items" value={totals.itemsTotal} />
              <Line label="Pickup fee" value={totals.pickupFee} />
              <Line label="Delivery fee" value={totals.deliveryFee} />
              {isExpress ? <Line label="Express fee" value={totals.expressFee} /> : null}
              {discount > 0 ? (
                <div className="flex justify-between text-primary">
                  <dt>Coupon discount ({coupon?.code})</dt>
                  <dd>−{formatINR(discount)}</dd>
                </div>
              ) : null}
              <div className="flex justify-between border-t border-border pt-2 text-base font-semibold">
                <dt>Total</dt>
                <dd>{formatINR(payable)}</dd>
              </div>
            </dl>
            {belowMinimum ? (
              <Badge variant="destructive" className="mt-3">
                Minimum order {formatINR(minOrder)}
              </Badge>
            ) : null}
            {formError ? <p className="mt-3 text-xs text-destructive">{formError}</p> : null}
            <Button
              className="mt-4 w-full"
              disabled={belowMinimum || pickupClosed || submit.isPending}
              onClick={() => {
                if (!selectedAddress) {
                  setFormError("Select or add a pickup address");
                  return;
                }
                if (pickupClosed) {
                  setFormError("This shop is closed on the selected date — pick another day");
                  return;
                }
                if (!pickupSlot) {
                  setFormError("Choose a pickup slot");
                  return;
                }
                setFormError(null);
                submit.mutate();
              }}
            >
              {submit.isPending ? "Placing order…" : `Place order · ${formatINR(payable)}`}
            </Button>
            <p className="mt-2 text-center text-xs text-muted-foreground">
              The vendor confirms your order before pickup.
            </p>
          </div>
        </aside>
      </div>
    </DashboardShell>
  );
}

function Line({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex justify-between text-muted-foreground">
      <dt>{label}</dt>
      <dd>{formatINR(value)}</dd>
    </div>
  );
}

function AddressForm({
  onSubmit,
  pending,
}: {
  onSubmit: (form: Omit<AddressRow, "id" | "is_default">) => void;
  pending: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [pin, setPin] = useState<PickedLocation | null>(null);
  const form = useForm<AddressFormValues>({
    resolver: zodResolver(addressSchema),
    defaultValues: BLANK_ADDRESS,
  });

  if (!open) {
    return (
      <Button variant="outline" size="sm" className="mt-4" onClick={() => setOpen(true)}>
        <Plus className="size-4" /> Add address
      </Button>
    );
  }

  const fields = [
    ["label", "Label"],
    ["line1", "Address line 1"],
    ["line2", "Address line 2"],
    ["city", "City"],
    ["state", "State"],
    ["pincode", "PIN code"],
  ] as const;

  return (
    <form
      className="mt-4 grid gap-3 rounded-lg border border-border p-3 sm:grid-cols-2"
      onSubmit={form.handleSubmit((values) => {
        onSubmit({
          ...values,
          line2: values.line2 || null,
          state: values.state || null,
          latitude: pin?.lat ?? null,
          longitude: pin?.lng ?? null,
        });
        form.reset(BLANK_ADDRESS);
        setPin(null);
        setOpen(false);
      })}
    >
      {fields.map(([key, label]) => (
        <div key={key} className="space-y-1">
          <Label htmlFor={`addr-${key}`}>{label}</Label>
          <Input id={`addr-${key}`} {...form.register(key)} />
          {form.formState.errors[key]?.message ? (
            <p className="text-xs text-destructive">{form.formState.errors[key]?.message}</p>
          ) : null}
        </div>
      ))}
      <div className="sm:col-span-2">
        <LocationPicker value={pin} onChange={setPin} />
      </div>
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" size="sm" disabled={pending}>
          Save address
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

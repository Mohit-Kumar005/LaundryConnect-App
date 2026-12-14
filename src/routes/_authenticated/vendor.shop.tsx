import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { VENDOR_NAV, VendorStatusBadge, useMyVendor } from "@/components/dashboard/vendor-shared";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { createVendorShop, updateVendorShop, type VendorProfileInput } from "@/lib/vendor";

/** ISO weekday labels; index 0 = Monday (ISODOW 1) … index 6 = Sunday (ISODOW 7). */
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export const Route = createFileRoute("/_authenticated/vendor/shop")({
  head: () => ({
    meta: [
      { title: "Shop settings | LaundryConnect" },
      { name: "description", content: "Register your laundry business and manage fees, capacity and turnaround times." },
      { property: "og:title", content: "Shop settings | LaundryConnect" },
      { property: "og:description", content: "Register your laundry business and manage fees, capacity and turnaround." },
    ],
  }),
  component: VendorShopPage,
});

const EMPTY: VendorProfileInput = {
  business_name: "",
  description: "",
  phone: "",
  city: "",
  area: "",
  address_line: "",
  min_order_amount: 0,
  avg_turnaround_hours: 24,
  pickup_fee: 0,
  delivery_fee: 0,
  express_fee: 0,
  max_orders_per_day: 20,
  max_orders_per_slot: 5,
  express_available: true,
  offers_pickup: true,
  offers_delivery: true,
};

const num = (min: number, max: number) => z.coerce.number().min(min, `Min ${min}`).max(max, `Max ${max}`);
const schema = z.object({
  business_name: z.string().trim().min(2, "Enter your business name").max(100),
  description: z.string().max(1000),
  phone: z.string().trim().regex(/^$|^[0-9+\- ]{7,15}$/, "Enter a valid phone number"),
  city: z.string().trim().min(2, "Enter a city").max(60),
  area: z.string().max(80),
  address_line: z.string().max(200),
  min_order_amount: num(0, 100000),
  avg_turnaround_hours: num(1, 240),
  pickup_fee: num(0, 10000),
  delivery_fee: num(0, 10000),
  express_fee: num(0, 10000),
  max_orders_per_day: num(1, 1000),
  max_orders_per_slot: num(1, 200),
  express_available: z.boolean(),
  offers_pickup: z.boolean(),
  offers_delivery: z.boolean(),
});

function VendorShopPage() {
  const { user } = useAuth();
  const { data: vendor, isLoading } = useMyVendor();
  const queryClient = useQueryClient();
  const form = useForm<VendorProfileInput>({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    resolver: zodResolver(schema) as any,
    defaultValues: EMPTY,
  });
  const { register, handleSubmit, reset, control, formState } = form;
  const errors = formState.errors;

  useEffect(() => {
    if (!vendor) return;
    reset({
      business_name: vendor.business_name,
      description: vendor.description ?? "",
      phone: vendor.phone ?? "",
      city: vendor.city,
      area: vendor.area ?? "",
      address_line: vendor.address_line ?? "",
      min_order_amount: vendor.min_order_amount,
      avg_turnaround_hours: vendor.avg_turnaround_hours,
      pickup_fee: vendor.pickup_fee,
      delivery_fee: vendor.delivery_fee,
      express_fee: vendor.express_fee,
      max_orders_per_day: vendor.max_orders_per_day,
      max_orders_per_slot: vendor.max_orders_per_slot,
      express_available: vendor.express_available,
      offers_pickup: vendor.offers_pickup,
      offers_delivery: vendor.offers_delivery,
    });
  }, [vendor, reset]);

  const save = useMutation({
    mutationFn: async (value: VendorProfileInput) => {
      if (vendor) await updateVendorShop(vendor.id, value);
      else await createVendorShop(user!.id, value);
    },
    onSuccess: () => {
      toast.success(vendor ? "Shop updated" : "Shop submitted for approval");
      void queryClient.invalidateQueries({ queryKey: ["my-vendor"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const err = (k: keyof VendorProfileInput) =>
    errors[k]?.message ? <p className="mt-1 text-xs text-destructive">{String(errors[k]?.message)}</p> : null;
  const text = (k: keyof VendorProfileInput, label: string) => (
    <div>
      <Label className="text-xs" htmlFor={k}>{label}</Label>
      <Input id={k} {...register(k)} />
      {err(k)}
    </div>
  );
  const num_ = (k: keyof VendorProfileInput, label: string) => (
    <div>
      <Label className="text-xs" htmlFor={k}>{label}</Label>
      <Input id={k} inputMode="numeric" {...register(k)} />
      {err(k)}
    </div>
  );
  const toggle = (k: "offers_pickup" | "offers_delivery" | "express_available", label: string) => (
    <label className="flex items-center gap-2 text-sm">
      <Controller control={control} name={k} render={({ field }) => (
        <Switch checked={Boolean(field.value)} onCheckedChange={field.onChange} />
      )} />
      {label}
    </label>
  );

  return (
    <DashboardShell title={vendor ? "Shop settings" : "Register your shop"} role="vendor" nav={VENDOR_NAV}>
      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : (
        <div className="space-y-5">
          {vendor ? (
            <div className="card-surface flex items-center gap-3 p-4 text-sm">
              <span className="text-muted-foreground">Listing status</span>
              <VendorStatusBadge status={vendor.status} />
            </div>
          ) : null}

          <div className="card-surface space-y-4 p-5">
            <h2 className="font-semibold">Business details</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              {text("business_name", "Business name")}
              {text("phone", "Phone")}
              {text("city", "City")}
              {text("area", "Area")}
            </div>
            {text("address_line", "Address")}
            <div>
              <Label className="text-xs" htmlFor="description">Description</Label>
              <Textarea id="description" rows={3} {...register("description")} />
              {err("description")}
            </div>
          </div>

          <div className="card-surface space-y-4 p-5">
            <h2 className="font-semibold">Fees, capacity and turnaround</h2>
            <div className="grid gap-4 sm:grid-cols-3">
              {num_("pickup_fee", "Pickup fee ₹")}
              {num_("delivery_fee", "Delivery fee ₹")}
              {num_("express_fee", "Express fee ₹")}
              {num_("min_order_amount", "Min order ₹")}
              {num_("avg_turnaround_hours", "Turnaround (h)")}
              {num_("max_orders_per_day", "Orders / day")}
              {num_("max_orders_per_slot", "Orders / slot")}
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              {toggle("offers_pickup", "Doorstep pickup")}
              {toggle("offers_delivery", "Doorstep delivery")}
              {toggle("express_available", "Express service")}
            </div>
          </div>

          {vendor ? <AvailabilityCard vendorId={vendor.id} workingDays={vendor.working_days ?? [1, 2, 3, 4, 5, 6]} /> : null}

          <Button disabled={save.isPending} onClick={handleSubmit((v) => save.mutate(v))}>
            {vendor ? "Save changes" : "Submit for approval"}
          </Button>
        </div>
      )}
    </DashboardShell>
  );
}

interface HolidayRow {
  id: string;
  holiday_date: string;
  reason: string | null;
}

function AvailabilityCard({ vendorId, workingDays }: { vendorId: string; workingDays: number[] }) {
  const queryClient = useQueryClient();
  const [days, setDays] = useState<number[]>(workingDays);
  const [newDate, setNewDate] = useState("");
  const [newReason, setNewReason] = useState("");

  const holidays = useQuery({
    queryKey: ["vendor-holidays", vendorId],
    queryFn: async (): Promise<HolidayRow[]> => {
      const { data, error } = await supabase
        .from("vendor_holidays")
        .select("id, holiday_date, reason")
        .eq("vendor_id", vendorId)
        .order("holiday_date", { ascending: true });
      if (error) throw error;
      return (data ?? []) as HolidayRow[];
    },
  });

  const saveDays = useMutation({
    mutationFn: async (next: number[]) => {
      if (next.length === 0) throw new Error("Keep at least one working day");
      const { error } = await supabase.from("vendors").update({ working_days: next }).eq("id", vendorId);
      if (error) throw error;
    },
    onSuccess: async (_, next) => {
      setDays(next);
      toast.success("Working days updated");
      await queryClient.invalidateQueries({ queryKey: ["my-vendor"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const addHoliday = useMutation({
    mutationFn: async () => {
      if (!newDate) throw new Error("Pick a date");
      const { error } = await supabase
        .from("vendor_holidays")
        .insert({ vendor_id: vendorId, holiday_date: newDate, reason: newReason || null });
      if (error) {
        if (error.code === "23505") throw new Error("That date is already marked as a holiday");
        throw error;
      }
    },
    onSuccess: async () => {
      setNewDate("");
      setNewReason("");
      toast.success("Holiday added");
      await queryClient.invalidateQueries({ queryKey: ["vendor-holidays", vendorId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const removeHoliday = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("vendor_holidays").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: async () => {
      toast.success("Holiday removed");
      await queryClient.invalidateQueries({ queryKey: ["vendor-holidays", vendorId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const toggleDay = (isoDay: number) => {
    const next = days.includes(isoDay) ? days.filter((d) => d !== isoDay) : [...days, isoDay].sort();
    saveDays.mutate(next);
  };

  return (
    <div className="card-surface space-y-4 p-5">
      <div>
        <h2 className="font-semibold">Availability</h2>
        <p className="text-xs text-muted-foreground">
          Customers cannot pick closed days for pickup. Existing orders are never changed.
        </p>
      </div>
      <div>
        <Label className="text-xs">Working days</Label>
        <div className="mt-2 flex flex-wrap gap-2">
          {WEEKDAYS.map((label, i) => {
            const isoDay = i + 1;
            const on = days.includes(isoDay);
            return (
              <button
                key={label}
                type="button"
                disabled={saveDays.isPending}
                onClick={() => toggleDay(isoDay)}
                className={`rounded-lg border px-3 py-1.5 text-sm transition-colors ${
                  on ? "border-primary bg-secondary font-medium" : "border-border text-muted-foreground"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>
      <div>
        <Label className="text-xs">Holidays (specific closed dates)</Label>
        <div className="mt-2 flex flex-wrap items-end gap-2">
          <Input type="date" value={newDate} onChange={(e) => setNewDate(e.target.value)} className="w-40" />
          <Input
            value={newReason}
            onChange={(e) => setNewReason(e.target.value)}
            placeholder="Reason (optional)"
            className="w-48"
          />
          <Button type="button" variant="outline" size="sm" onClick={() => addHoliday.mutate()} disabled={addHoliday.isPending}>
            Add holiday
          </Button>
        </div>
        <ul className="mt-3 space-y-1 text-sm">
          {(holidays.data ?? []).map((h) => (
            <li key={h.id} className="flex items-center gap-3">
              <span className="font-medium">{h.holiday_date}</span>
              <span className="text-muted-foreground">{h.reason ?? ""}</span>
              <button
                type="button"
                className="ml-auto text-muted-foreground hover:text-destructive"
                onClick={() => removeHoliday.mutate(h.id)}
                aria-label={`Remove holiday ${h.holiday_date}`}
              >
                <Trash2 className="size-4" />
              </button>
            </li>
          ))}
          {holidays.data?.length === 0 ? (
            <li className="text-muted-foreground">No holidays scheduled.</li>
          ) : null}
        </ul>
      </div>
    </div>
  );
}

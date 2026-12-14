import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Pencil, Plus, TicketPercent } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import { EmptyState } from "@/components/dashboard/DashboardShell";
import { AdminPage } from "@/components/dashboard/admin-shared";
import { adminCouponsQuery, adminVendorsQuery, type AdminCouponRow } from "@/lib/admin";
import { formatINR } from "@/lib/roles";

export const Route = createFileRoute("/_authenticated/admin/coupons")({
  head: () => ({
    meta: [
      { title: "Coupons | LaundryConnect" },
      { name: "description", content: "Create and manage discount coupons for the marketplace." },
    ],
  }),
  component: AdminCoupons,
});

interface CouponFormState {
  id: string | null;
  code: string;
  type: "PERCENT" | "FIXED";
  value: string;
  min_order_amount: string;
  max_discount: string;
  expires_at: string;
  usage_limit: string;
  vendor_id: string;
}

const BLANK: CouponFormState = {
  id: null,
  code: "",
  type: "PERCENT",
  value: "",
  min_order_amount: "0",
  max_discount: "",
  expires_at: "",
  usage_limit: "",
  vendor_id: "all",
};

function AdminCoupons() {
  const coupons = useQuery(adminCouponsQuery);
  const vendors = useQuery(adminVendorsQuery);
  const queryClient = useQueryClient();
  const [form, setForm] = useState<CouponFormState>(BLANK);
  const [open, setOpen] = useState(false);

  const save = useMutation({
    mutationFn: async () => {
      const code = form.code.trim().toUpperCase();
      if (!/^[A-Z0-9_-]{3,32}$/.test(code)) throw new Error("Code must be 3–32 letters, numbers, - or _");
      const value = Number(form.value);
      if (!Number.isFinite(value) || value <= 0) throw new Error("Enter a valid discount value");
      if (form.type === "PERCENT" && value > 100) throw new Error("Percentage cannot exceed 100");
      const payload = {
        code,
        type: form.type,
        value,
        min_order_amount: Number(form.min_order_amount) || 0,
        max_discount: form.max_discount ? Number(form.max_discount) : null,
        expires_at: form.expires_at ? new Date(`${form.expires_at}T23:59:59`).toISOString() : null,
        usage_limit: form.usage_limit ? Number(form.usage_limit) : null,
        vendor_id: form.vendor_id === "all" ? null : form.vendor_id,
        is_active: true,
      };
      if (form.id) {
        const { error } = await supabase.from("coupons").update(payload).eq("id", form.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("coupons").insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: async () => {
      toast.success(form.id ? "Coupon updated" : "Coupon created");
      setForm(BLANK);
      setOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["admin", "coupons"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const toggle = useMutation({
    mutationFn: async ({ id, is_active }: { id: string; is_active: boolean }) => {
      const { error } = await supabase.from("coupons").update({ is_active }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["admin", "coupons"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const edit = (c: AdminCouponRow) => {
    setForm({
      id: c.id,
      code: c.code,
      type: c.type,
      value: String(c.value),
      min_order_amount: String(c.min_order_amount),
      max_discount: c.max_discount != null ? String(c.max_discount) : "",
      expires_at: c.expires_at ? c.expires_at.slice(0, 10) : "",
      usage_limit: c.usage_limit != null ? String(c.usage_limit) : "",
      vendor_id: c.vendor_id ?? "all",
    });
    setOpen(true);
  };

  const describe = (c: AdminCouponRow) =>
    c.type === "PERCENT"
      ? `${Number(c.value)}% off${c.max_discount != null ? ` (max ${formatINR(Number(c.max_discount))})` : ""}`
      : `${formatINR(Number(c.value))} off`;

  return (
    <AdminPage title="Coupons">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Discounts are validated and applied on the server at checkout.
        </p>
        <Button
          onClick={() => {
            setForm(BLANK);
            setOpen((v) => !v);
          }}
        >
          <Plus className="size-4" /> New coupon
        </Button>
      </div>

      {open ? (
        <form
          className="card-surface mt-4 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <div className="space-y-1">
            <Label htmlFor="c-code">Code</Label>
            <Input
              id="c-code"
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
              placeholder="WELCOME10"
              required
            />
          </div>
          <div className="space-y-1">
            <Label>Type</Label>
            <Select value={form.type} onValueChange={(v) => setForm({ ...form, type: v as "PERCENT" | "FIXED" })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="PERCENT">Percentage</SelectItem>
                <SelectItem value="FIXED">Fixed amount</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="c-value">{form.type === "PERCENT" ? "Percent" : "Amount (₹)"}</Label>
            <Input
              id="c-value"
              type="number"
              min="1"
              step="0.01"
              value={form.value}
              onChange={(e) => setForm({ ...form, value: e.target.value })}
              required
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="c-min">Minimum order (₹)</Label>
            <Input
              id="c-min"
              type="number"
              min="0"
              step="0.01"
              value={form.min_order_amount}
              onChange={(e) => setForm({ ...form, min_order_amount: e.target.value })}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="c-max">Max discount (₹, optional)</Label>
            <Input
              id="c-max"
              type="number"
              min="0"
              step="0.01"
              value={form.max_discount}
              onChange={(e) => setForm({ ...form, max_discount: e.target.value })}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="c-exp">Expiry date (optional)</Label>
            <Input
              id="c-exp"
              type="date"
              value={form.expires_at}
              onChange={(e) => setForm({ ...form, expires_at: e.target.value })}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="c-limit">Usage limit (optional)</Label>
            <Input
              id="c-limit"
              type="number"
              min="1"
              value={form.usage_limit}
              onChange={(e) => setForm({ ...form, usage_limit: e.target.value })}
            />
          </div>
          <div className="space-y-1">
            <Label>Shop restriction</Label>
            <Select value={form.vendor_id} onValueChange={(v) => setForm({ ...form, vendor_id: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All shops</SelectItem>
                {(vendors.data ?? []).map((v) => (
                  <SelectItem key={v.id} value={v.id}>
                    {v.business_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex gap-2 sm:col-span-2 lg:col-span-4">
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? "Saving…" : form.id ? "Save changes" : "Create coupon"}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : null}

      <div className="mt-6 space-y-2">
        {coupons.isLoading ? <p className="text-sm text-muted-foreground">Loading coupons…</p> : null}
        {!coupons.isLoading && (coupons.data ?? []).length === 0 ? (
          <EmptyState title="No coupons yet" body="Create your first coupon to offer discounts at checkout." />
        ) : null}
        {(coupons.data ?? []).map((c) => {
          const expired = c.expires_at ? new Date(c.expires_at).getTime() < Date.now() : false;
          const exhausted = c.usage_limit != null && c.used_count >= c.usage_limit;
          return (
            <div key={c.id} className="card-surface flex flex-wrap items-center gap-3 p-4 text-sm">
              <TicketPercent className="size-4 text-primary" />
              <span className="font-display font-semibold">{c.code}</span>
              <span className="text-muted-foreground">{describe(c)}</span>
              {Number(c.min_order_amount) > 0 ? (
                <span className="text-xs text-muted-foreground">min {formatINR(Number(c.min_order_amount))}</span>
              ) : null}
              {c.vendor_id ? (
                <Badge variant="outline">
                  {(vendors.data ?? []).find((v) => v.id === c.vendor_id)?.business_name ?? "One shop"}
                </Badge>
              ) : null}
              {c.expires_at ? (
                <span className="text-xs text-muted-foreground">
                  expires {c.expires_at.slice(0, 10)}
                </span>
              ) : null}
              <span className="text-xs text-muted-foreground">
                used {c.used_count}
                {c.usage_limit != null ? `/${c.usage_limit}` : ""}
              </span>
              {expired ? <Badge variant="destructive">Expired</Badge> : null}
              {exhausted ? <Badge variant="destructive">Exhausted</Badge> : null}
              <div className="ml-auto flex items-center gap-3">
                <Button variant="ghost" size="sm" onClick={() => edit(c)}>
                  <Pencil className="size-4" /> Edit
                </Button>
                <Switch
                  checked={c.is_active}
                  onCheckedChange={(v) => toggle.mutate({ id: c.id, is_active: v })}
                  aria-label={`${c.is_active ? "Deactivate" : "Activate"} ${c.code}`}
                />
              </div>
            </div>
          );
        })}
      </div>
    </AdminPage>
  );
}

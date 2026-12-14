import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { createFileRoute } from "@tanstack/react-router";
import { addressSchema, profileSchema, BLANK_ADDRESS } from "@/lib/validation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Home, Star, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { CUSTOMER_NAV } from "@/lib/nav";
import { VENDOR_NAV } from "@/components/dashboard/vendor-shared";
import { DELIVERY_NAV } from "@/components/dashboard/delivery-shared";
import { ADMIN_NAV } from "@/components/dashboard/admin-shared";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { addressesQuery, type AddressRow } from "@/lib/orders";
import { LocationPicker, type PickedLocation } from "@/components/map/LocationPicker";
import type { AppRole } from "@/lib/roles";

export const Route = createFileRoute("/_authenticated/profile")({
  head: () => ({
    meta: [
      { title: "Your profile and addresses | LaundryConnect" },
      {
        name: "description",
        content: "Update your name, phone number and saved pickup addresses for laundry orders.",
      },
      { property: "og:title", content: "Your profile and addresses | LaundryConnect" },
      { property: "og:description", content: "Manage your LaundryConnect account details and pickup addresses." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ProfilePage,
});

const BLANK = BLANK_ADDRESS;
type ProfileForm = z.infer<typeof profileSchema>;
type AddressForm = z.infer<typeof addressSchema>;
const Err = ({ msg }: { msg?: string | undefined }) => (msg ? <p className="text-xs text-destructive">{msg}</p> : null);

function ProfilePage() {
  const { user, profile, roles, refresh } = useAuth();
  const queryClient = useQueryClient();

  const role: AppRole = roles.includes("admin")
    ? "admin"
    : roles.includes("vendor")
      ? "vendor"
      : roles.includes("delivery")
        ? "delivery"
        : "customer";
  const nav =
    role === "admin" ? ADMIN_NAV : role === "vendor" ? VENDOR_NAV : role === "delivery" ? DELIVERY_NAV : CUSTOMER_NAV;

  const pf = useForm<ProfileForm>({ resolver: zodResolver(profileSchema), defaultValues: { full_name: "", phone: "" } });
  const af = useForm<AddressForm>({ resolver: zodResolver(addressSchema), defaultValues: BLANK });
  const [pin, setPin] = useState<PickedLocation | null>(null);

  useEffect(() => {
    pf.reset({ full_name: profile?.full_name ?? "", phone: profile?.phone ?? "" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.full_name, profile?.phone]);

  const { data: addresses } = useQuery(addressesQuery);

  const saveProfile = useMutation({
    mutationFn: async ({ full_name, phone }: ProfileForm) => {
      const { error } = await supabase
        .from("profiles")
        .update({ full_name, phone: phone || null })
        .eq("id", user!.id);
      if (error) throw error;
    },
    onSuccess: async () => {
      await refresh();
      toast.success("Profile updated");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const addAddress = useMutation({
    mutationFn: async (form: AddressForm) => {
      const { error } = await supabase.from("addresses").insert({
        user_id: user!.id,
        label: form.label.trim() || "Home",
        line1: form.line1.trim(),
        line2: form.line2.trim() || null,
        city: form.city.trim(),
        state: form.state.trim() || null,
        pincode: form.pincode.trim(),
        latitude: pin?.lat ?? null,
        longitude: pin?.lng ?? null,
        is_default: (addresses ?? []).length === 0,
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      af.reset(BLANK);
      setPin(null);
      await queryClient.invalidateQueries({ queryKey: ["addresses"] });
      toast.success("Address added");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const makeDefault = useMutation({
    mutationFn: async (id: string) => {
      const a = await supabase.from("addresses").update({ is_default: false }).eq("user_id", user!.id);
      if (a.error) throw a.error;
      const b = await supabase.from("addresses").update({ is_default: true }).eq("id", id);
      if (b.error) throw b.error;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["addresses"] });
      toast.success("Default address updated");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const removeAddress = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("addresses").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["addresses"] });
      toast.success("Address removed");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <DashboardShell title="Profile" role={role} nav={nav}>
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card-surface p-5">
          <h2 className="font-semibold">Account details</h2>
          <p className="mt-1 text-sm text-muted-foreground">{user?.email}</p>
          <div className="mt-4 space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="full_name">Full name</Label>
              <Input id="full_name" {...pf.register("full_name")} />
              <Err msg={pf.formState.errors.full_name?.message} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="phone">Phone</Label>
              <Input id="phone" {...pf.register("phone")} placeholder="98765 43210" />
              <Err msg={pf.formState.errors.phone?.message} />
            </div>
            <Button onClick={pf.handleSubmit((v) => saveProfile.mutate(v))} disabled={saveProfile.isPending}>
              {saveProfile.isPending ? "Saving…" : "Save changes"}
            </Button>
          </div>

          <div className="mt-6 flex flex-wrap gap-2 border-t border-border pt-4">
            {roles.length === 0 ? (
              <span className="text-sm text-muted-foreground">No roles assigned</span>
            ) : (
              roles.map((r) => (
                <Badge key={r} variant="secondary">
                  {r}
                </Badge>
              ))
            )}
          </div>
        </section>

        <section className="card-surface p-5">
          <h2 className="font-semibold">Saved addresses</h2>
          <ul className="mt-4 space-y-3">
            {(addresses ?? []).length === 0 ? (
              <li className="text-sm text-muted-foreground">No addresses yet.</li>
            ) : (
              (addresses ?? []).map((a: AddressRow) => (
                <li key={a.id} className="flex items-start justify-between gap-3 rounded-lg border border-border p-3">
                  <div className="text-sm">
                    <p className="flex items-center gap-2 font-medium">
                      <Home className="size-4 text-primary" /> {a.label}
                      {a.is_default ? <Badge variant="secondary">Default</Badge> : null}
                    </p>
                    <p className="mt-1 text-muted-foreground">
                      {a.line1}
                      {a.line2 ? `, ${a.line2}` : ""}
                      <br />
                      {a.city} {a.state ? `, ${a.state}` : ""} {a.pincode}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    {!a.is_default ? (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label="Make default"
                        onClick={() => makeDefault.mutate(a.id)}
                      >
                        <Star className="size-4" />
                      </Button>
                    ) : null}
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Remove address"
                      onClick={() => removeAddress.mutate(a.id)}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </li>
              ))
            )}
          </ul>

          <div className="mt-5 space-y-3 border-t border-border pt-4">
            <h3 className="text-sm font-semibold">Add a new address</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Input
                  placeholder="Label (Home, Office)"
                  {...af.register("label")}
                />
                <Err msg={af.formState.errors.label?.message} />
              </div>
              <div className="space-y-1">
                <Input
                  placeholder="Pincode"
                  {...af.register("pincode")}
                />
                <Err msg={af.formState.errors.pincode?.message} />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Input
                  placeholder="Street address"
                  {...af.register("line1")}
                />
                <Err msg={af.formState.errors.line1?.message} />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Input
                  placeholder="Apartment, landmark (optional)"
                  {...af.register("line2")}
                />
                <Err msg={af.formState.errors.line2?.message} />
              </div>
              <div className="space-y-1">
                <Input
                  placeholder="City"
                  {...af.register("city")}
                />
                <Err msg={af.formState.errors.city?.message} />
              </div>
              <div className="space-y-1">
                <Input
                  placeholder="State"
                  {...af.register("state")}
                />
                <Err msg={af.formState.errors.state?.message} />
              </div>
            </div>
            <LocationPicker value={pin} onChange={setPin} />
            <Button variant="secondary" onClick={af.handleSubmit((v) => addAddress.mutate(v))} disabled={addAddress.isPending}>
              {addAddress.isPending ? "Saving…" : "Add address"}
            </Button>
          </div>
        </section>
      </div>
    </DashboardShell>
  );
}

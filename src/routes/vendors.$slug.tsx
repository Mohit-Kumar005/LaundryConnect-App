import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Clock, MapPin, Minus, Phone, Plus, Star, Truck, WashingMachine, CheckCircle2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PublicShell } from "@/components/site/PublicShell";
import { vendorBySlugQuery, vendorPricesQuery } from "@/lib/queries";
import { formatINR } from "@/lib/roles";
import { useCart } from "@/lib/cart";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { ReviewList } from "@/components/reviews/ReviewList";
import { vendorReviewsQuery } from "@/lib/reviews";


export const Route = createFileRoute("/vendors/$slug")({
  head: ({ params }) => {
    const name = params.slug
      .split("-")
      .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
      .join(" ");
    return {
      meta: [
        { title: `${name} — vendor profile | LaundryConnect` },
        {
          name: "description",
          content: `See ${name}'s laundry rate card, services, turnaround time, pickup availability and customer rating on LaundryConnect.`,
        },
        { property: "og:title", content: `${name} on LaundryConnect` },
        { property: "og:description", content: `Rate card, services and pickup availability for ${name}.` },
      ],
    };
  },
  component: VendorDetail,
});

function VendorDetail() {
  const { slug } = Route.useParams();
  const { data: vendor, isLoading } = useQuery(vendorBySlugQuery(slug));
  const { data: prices } = useQuery({
    ...vendorPricesQuery(vendor?.id ?? ""),
    enabled: Boolean(vendor?.id),
  });
  const { data: reviews } = useQuery({
    ...vendorReviewsQuery(vendor?.id ?? ""),
    enabled: Boolean(vendor?.id),
  });
  const [service, setService] = useState("all");
  const cart = useCart();
  const { isAuthenticated } = useAuth();

  const { data: holidays } = useQuery({
    queryKey: ["vendor-holidays", vendor?.id],
    enabled: Boolean(vendor?.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("vendor_holidays")
        .select("holiday_date, reason")
        .eq("vendor_id", vendor!.id)
        .gte("holiday_date", new Date().toISOString().slice(0, 10))
        .order("holiday_date", { ascending: true })
        .limit(5);
      if (error) throw error;
      return (data ?? []) as { holiday_date: string; reason: string | null }[];
    },
  });
  const upcomingHolidays = (holidays ?? []).map(
    (h) => `${h.holiday_date}${h.reason ? ` (${h.reason})` : ""}`,
  );
  const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const offDays =
    vendor && vendor.working_days && vendor.working_days.length < 7
      ? DAY_NAMES.filter((_, i) => !vendor.working_days!.includes(i + 1)).join(", ")
      : "";

  useEffect(() => {
    if (vendor) cart.setVendor({ id: vendor.id, slug: vendor.slug, name: vendor.business_name });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vendor?.id]);


  const services = useMemo(
    () => Array.from(new Set((prices ?? []).map((p) => p.services?.name).filter(Boolean) as string[])),
    [prices],
  );

  const rows = useMemo(() => {
    const filtered = (prices ?? []).filter((p) => service === "all" || p.services?.name === service);
    return filtered.sort((a, b) =>
      (a.clothing_items?.name ?? "").localeCompare(b.clothing_items?.name ?? "") ||
      (a.services?.name ?? "").localeCompare(b.services?.name ?? ""),
    );
  }, [prices, service]);

  if (isLoading) {
    return (
      <PublicShell>
        <div className="mx-auto max-w-6xl space-y-4 px-4 py-12">
          <Skeleton className="h-40 rounded-xl" />
          <Skeleton className="h-96 rounded-xl" />
        </div>
      </PublicShell>
    );
  }

  if (!vendor) {
    return (
      <PublicShell>
        <div className="mx-auto max-w-lg px-4 py-24 text-center">
          <WashingMachine className="mx-auto size-10 text-muted-foreground" />
          <h1 className="mt-4 text-2xl font-semibold">Vendor not found</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            This vendor may not exist or is not approved on the platform yet.
          </p>
          <Button className="mt-6" asChild>
            <Link to="/vendors">Back to vendors</Link>
          </Button>
        </div>
      </PublicShell>
    );
  }

  return (
    <PublicShell>
      <div className="border-b border-border bg-hero">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-12 md:flex-row md:items-center md:justify-between">
          <div className="flex gap-4">
            <div className="bg-brand flex size-14 shrink-0 items-center justify-center rounded-2xl">
              <WashingMachine className="size-7 text-primary-foreground" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-semibold sm:text-3xl">{vendor.business_name}</h1>
                <Badge className="gap-1 bg-success text-success-foreground">
                  <CheckCircle2 className="size-3" /> Approved
                </Badge>
              </div>
              <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground">
                <MapPin className="size-3.5" /> {vendor.address_line ?? vendor.area}, {vendor.city}
              </p>
              <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground">
                <Clock className="size-3.5" /> Open {vendor.opens_at.slice(0, 5)}–{vendor.closes_at.slice(0, 5)}
                {offDays ? ` · Closed ${offDays}` : " · Open all week"}
              </p>
              {upcomingHolidays.length > 0 ? (
                <p className="mt-1 text-xs text-warning">
                  Holiday{upcomingHolidays.length > 1 ? "s" : ""}: {upcomingHolidays.join(", ")}
                </p>
              ) : null}
              <p className="mt-3 max-w-xl text-sm text-muted-foreground">{vendor.description}</p>
            </div>
          </div>
          <div className="card-surface w-full shrink-0 p-5 md:w-64">
            <p className="flex items-center gap-1 text-2xl font-semibold">
              <Star className="size-5 fill-warning text-warning" />
              {Number(vendor.rating).toFixed(1)}
              <span className="text-sm font-normal text-muted-foreground">/ 5</span>
            </p>
            <p className="text-xs text-muted-foreground">{vendor.rating_count} customer reviews</p>
            <Button className="mt-4 w-full" asChild>
              {isAuthenticated ? (
                <Link to="/checkout">Review basket</Link>
              ) : (
                <Link to="/auth" search={{ mode: "register" }}>
                  Book with this vendor
                </Link>
              )}
            </Button>
            <p className="mt-2 text-center text-xs text-muted-foreground">
              {isAuthenticated ? "Add garments below, then confirm your slot" : "Sign in to start the booking wizard"}
            </p>

          </div>
        </div>
      </div>

      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-10 lg:grid-cols-[1fr_300px]">
        <div className="card-surface overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-semibold">Rate card</h2>
              <p className="text-xs text-muted-foreground">Prices set by the vendor, stored in the platform database.</p>
            </div>
            <Select value={service} onValueChange={setService}>
              <SelectTrigger className="sm:w-56">
                <SelectValue placeholder="All services" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All services</SelectItem>
                {services.map((s) => (
                  <SelectItem key={s} value={s}>
                    {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="max-h-[520px] overflow-x-auto">
            <Table className="w-full table-fixed text-xs sm:text-sm">
              <TableHeader className="sticky top-0 bg-card">
                <TableRow>
                  <TableHead className="px-1.5 py-2 sm:px-3">Item</TableHead>
                  <TableHead className="px-1.5 py-2 sm:px-3">Service</TableHead>
                  <TableHead className="text-right px-1.5 py-2 sm:px-3">Price</TableHead>
                  <TableHead className="px-1.5 py-2 text-center sm:px-3">Ready in</TableHead>
                  <TableHead className="px-1.5 py-2 text-center sm:px-3">Qty</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => {
                  const qty = cart.quantityOf(r.id);
                  const line = {
                    priceId: r.id,
                    clothingItemId: r.clothing_item_id,
                    serviceId: r.service_id,
                    itemName: r.clothing_items?.name ?? "Item",
                    serviceName: r.services?.name ?? "Service",
                    unitPrice: Number(r.price),
                  };
                  return (
                    <TableRow key={r.id}>
                      <TableCell className="font-medium px-1.5 py-2 sm:px-3">{r.clothing_items?.name}</TableCell>
                      <TableCell className="text-muted-foreground px-1.5 py-2 sm:px-3">{r.services?.name}</TableCell>
                      <TableCell className="text-right font-medium px-1.5 py-2 sm:px-3">{formatINR(Number(r.price))}</TableCell>
                      <TableCell className="text-center text-muted-foreground px-1.5 py-2 sm:px-3">{r.processing_hours}h</TableCell>
                      <TableCell className="px-1.5 py-2 text-center sm:px-3">
                        <div className="flex items-center justify-center gap-0.5 sm:gap-1">
                          <Button
                            size="icon"
                            variant="outline"
                            className="size-6 sm:size-7"
                            aria-label={`Remove one ${line.itemName}`}
                            disabled={qty === 0}
                            onClick={() => cart.setQuantity(line, Math.max(0, qty - 1))}
                          >
                            <Minus className="size-3.5" />
                          </Button>
                          <span className="w-6 text-center text-sm tabular-nums">{qty}</span>
                          <Button
                            size="icon"
                            variant="outline"
                            className="size-6 sm:size-7"
                            aria-label={`Add one ${line.itemName}`}
                            onClick={() => cart.setQuantity(line, qty + 1)}
                          >
                            <Plus className="size-3.5" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
                {rows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="py-10 text-center text-sm text-muted-foreground">
                      No prices published for this selection yet.
                    </TableCell>
                  </TableRow>
                ) : null}

              </TableBody>
            </Table>
          </div>

          <div className="card-surface mt-6 p-5">
            <h2 className="text-lg font-semibold">Customer reviews</h2>
            <p className="mb-4 mt-1 text-sm text-muted-foreground">
              Ratings come only from customers whose orders were delivered by this shop.
            </p>
            <ReviewList reviews={reviews ?? []} />
          </div>
        </div>


        <aside className="space-y-4">
          <div className="card-surface p-5">
            <h3 className="text-sm font-semibold">Service details</h3>
            <ul className="mt-3 space-y-3 text-sm">
              <Row icon={Clock} label="Average turnaround" value={`${vendor.avg_turnaround_hours} hours`} />
              <Row
                icon={Clock}
                label="Working hours"
                value={`${vendor.opens_at.slice(0, 5)} – ${vendor.closes_at.slice(0, 5)}`}
              />
              <Row icon={Truck} label="Pickup fee" value={formatINR(Number(vendor.pickup_fee))} />
              <Row icon={Truck} label="Delivery fee" value={formatINR(Number(vendor.delivery_fee))} />
              <Row icon={WashingMachine} label="Express fee" value={formatINR(Number(vendor.express_fee))} />
              <Row icon={WashingMachine} label="Minimum order" value={formatINR(Number(vendor.min_order_amount))} />
              {vendor.phone ? <Row icon={Phone} label="Phone" value={vendor.phone} /> : null}
            </ul>
          </div>
          <div className="card-surface p-5">
            <h3 className="text-sm font-semibold">Capacity</h3>
            <p className="mt-2 text-sm text-muted-foreground">
              Accepts up to <strong className="text-foreground">{vendor.max_orders_per_day}</strong> orders per day and{" "}
              <strong className="text-foreground">{vendor.max_orders_per_slot}</strong> per pickup slot. Slots close
              automatically once full.
            </p>
          </div>
        </aside>
      </div>

      {cart.count > 0 ? (
        <div className="sticky bottom-0 z-30 border-t border-border bg-card/95 backdrop-blur">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
            <p className="text-sm">
              <strong>{cart.count}</strong> garment{cart.count === 1 ? "" : "s"} ·{" "}
              <strong>{formatINR(cart.subtotal)}</strong>
              <span className="ml-2 text-muted-foreground">
                Minimum order {formatINR(Number(vendor.min_order_amount))}
              </span>
            </p>
            <div className="flex gap-2">
              <Button variant="ghost" size="sm" onClick={() => cart.clear()}>
                Clear
              </Button>
              <Button asChild size="sm">
                {isAuthenticated ? (
                  <Link to="/checkout">Continue to checkout</Link>
                ) : (
                  <Link to="/auth" search={{ mode: "login" }}>
                    Sign in to checkout
                  </Link>
                )}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </PublicShell>

  );
}

function Row({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
}) {
  return (
    <li className="flex items-center justify-between gap-3">
      <span className="flex items-center gap-2 text-muted-foreground">
        <Icon className="size-4" /> {label}
      </span>
      <span className="font-medium">{value}</span>
    </li>
  );
}

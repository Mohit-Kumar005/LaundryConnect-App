import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Search, Star, Clock, MapPin, Truck, WashingMachine, SlidersHorizontal } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PublicShell } from "@/components/site/PublicShell";
import { vendorsQuery, type VendorRow } from "@/lib/queries";
import { formatINR } from "@/lib/roles";
import { distanceKm, formatDistance } from "@/lib/geo";
import { toast } from "sonner";

export const Route = createFileRoute("/vendors/")({
  head: () => ({
    meta: [
      { title: "Browse local laundry vendors | LaundryConnect" },
      {
        name: "description",
        content:
          "Search and compare approved laundry vendors by rating, turnaround time, minimum order and delivery availability.",
      },
      { property: "og:title", content: "Browse local laundry vendors" },
      { property: "og:description", content: "Compare ratings, prices and turnaround times of nearby laundry vendors." },
    ],
  }),
  component: VendorsPage,
});

type SortKey = "recommended" | "rating" | "fastest" | "min_order" | "nearest";

function VendorsPage() {
  const { data, isLoading, error } = useQuery(vendorsQuery);
  const [q, setQ] = useState("");
  const [city, setCity] = useState("all");
  const [sort, setSort] = useState<SortKey>("recommended");
  const [me, setMe] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);

  const cities = useMemo(() => Array.from(new Set((data ?? []).map((v) => v.city))), [data]);

  const withDistance = useMemo(
    () =>
      (data ?? []).map((v) => ({
        ...v,
        distance:
          me && v.latitude != null && v.longitude != null
            ? distanceKm(me, { lat: Number(v.latitude), lng: Number(v.longitude) })
            : null,
      })),
    [data, me],
  );

  const list = useMemo(() => {
    let rows = [...withDistance];
    const term = q.trim().toLowerCase();
    if (term) {
      rows = rows.filter((v) =>
        [v.business_name, v.area ?? "", v.city, v.description ?? ""].join(" ").toLowerCase().includes(term),
      );
    }
    if (city !== "all") rows = rows.filter((v) => v.city === city);
    rows.sort((a, b) => {
      if (sort === "rating") return Number(b.rating) - Number(a.rating);
      if (sort === "fastest") return a.avg_turnaround_hours - b.avg_turnaround_hours;
      if (sort === "min_order") return Number(a.min_order_amount) - Number(b.min_order_amount);
      if (sort === "nearest")
        return (a.distance ?? Number.POSITIVE_INFINITY) - (b.distance ?? Number.POSITIVE_INFINITY);
      return score(b) - score(a);
    });
    return rows;
  }, [withDistance, q, city, sort]);

  const locateMe = () => {
    if (!navigator.geolocation) {
      toast.error("Your browser does not support location access — use the city filter instead");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setMe({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setSort("nearest");
        setLocating(false);
        toast.success("Showing shops nearest to you");
      },
      () => {
        setLocating(false);
        toast.error("Location permission denied — you can still filter by city");
      },
      { timeout: 8000 },
    );
  };

  return (
    <PublicShell>
      <div className="border-b border-border bg-hero">
        <div className="mx-auto max-w-6xl px-4 py-12">
          <h1 className="text-3xl font-semibold sm:text-4xl">Find a laundry vendor</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Only vendors approved by the platform appear here. Compare their rate cards before booking.
          </p>
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-4 py-8">
        <div className="card-surface flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={q}
              maxLength={80}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search vendors, areas or services"
              className="pl-9"
            />
          </div>
          <Select value={city} onValueChange={setCity}>
            <SelectTrigger className="sm:w-44">
              <MapPin className="size-4" />
              <SelectValue placeholder="City" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All cities</SelectItem>
              {cities.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={sort} onValueChange={(v) => setSort(v as SortKey)}>
            <SelectTrigger className="sm:w-48">
              <SlidersHorizontal className="size-4" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="recommended">Recommended</SelectItem>
              {me ? <SelectItem value="nearest">Nearest first</SelectItem> : null}
              <SelectItem value="rating">Highest rated</SelectItem>
              <SelectItem value="fastest">Fastest turnaround</SelectItem>
              <SelectItem value="min_order">Lowest minimum order</SelectItem>
            </SelectContent>
          </Select>
          <Button
            type="button"
            variant={me ? "secondary" : "outline"}
            onClick={locateMe}
            disabled={locating}
            className="sm:w-auto"
          >
            <MapPin className="size-4" />
            {locating ? "Locating…" : me ? "Location on" : "Near me"}
          </Button>
        </div>

        {error ? (
          <p className="mt-10 text-center text-sm text-destructive">
            Could not load vendors. Please refresh and try again.
          </p>
        ) : null}

        <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {isLoading
            ? Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-56 rounded-xl" />)
            : list.map((v) => <VendorCard key={v.id} vendor={v} distance={v.distance} />)}
        </div>

        {!isLoading && list.length === 0 ? (
          <div className="card-surface mt-6 p-12 text-center">
            <WashingMachine className="mx-auto size-8 text-muted-foreground" />
            <h2 className="mt-4 font-semibold">No vendors match your search</h2>
            <p className="mt-1 text-sm text-muted-foreground">Try a different city or clear the search box.</p>
            <Button
              className="mt-4"
              variant="outline"
              onClick={() => {
                setQ("");
                setCity("all");
              }}
            >
              Reset filters
            </Button>
          </div>
        ) : null}
      </div>
    </PublicShell>
  );
}

/** Transparent recommendation score — rating, reliability, speed and affordability. */
function score(v: VendorRow) {
  const rating = (Number(v.rating) / 5) * 40;
  const reliability = Math.min(v.completed_orders / 2000, 1) * 20;
  const speed = Math.max(0, 1 - v.avg_turnaround_hours / 72) * 25;
  const affordability = Math.max(0, 1 - Number(v.min_order_amount) / 500) * 15;
  return rating + reliability + speed + affordability;
}

function VendorCard({ vendor, distance }: { vendor: VendorRow; distance: number | null }) {
  return (
    <Link
      to="/vendors/$slug"
      params={{ slug: vendor.slug }}
      className="card-surface group flex flex-col p-5 transition-shadow hover:shadow-[var(--shadow-lift)]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="bg-brand flex size-11 items-center justify-center rounded-xl">
          <WashingMachine className="size-5 text-primary-foreground" />
        </div>
        <span className="flex items-center gap-1 text-sm font-medium">
          <Star className="size-4 fill-warning text-warning" />
          {Number(vendor.rating).toFixed(1)}
          <span className="text-xs text-muted-foreground">({vendor.rating_count})</span>
        </span>
      </div>
      <h2 className="mt-4 font-semibold group-hover:text-primary">{vendor.business_name}</h2>
      <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground">
        <MapPin className="size-3.5" /> {vendor.area}, {vendor.city}
        {distance != null ? <span className="text-primary">· {formatDistance(distance)} away</span> : null}
      </p>
      <p className="mt-3 line-clamp-2 flex-1 text-sm text-muted-foreground">{vendor.description}</p>
      <div className="mt-4 flex flex-wrap gap-2 text-xs">
        <Badge variant="secondary" className="gap-1">
          <Clock className="size-3" /> {vendor.avg_turnaround_hours}h
        </Badge>
        <Badge variant="secondary">Min {formatINR(Number(vendor.min_order_amount))}</Badge>
        {vendor.offers_delivery ? (
          <Badge variant="secondary" className="gap-1">
            <Truck className="size-3" /> Delivery
          </Badge>
        ) : null}
        {vendor.express_available ? <Badge variant="secondary">Express</Badge> : null}
      </div>
    </Link>
  );
}

import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  CalendarClock,
  ShieldCheck,
  Sparkles,
  Star,
  Truck,
  WashingMachine,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { PublicShell } from "@/components/site/PublicShell";
import { vendorsQuery } from "@/lib/queries";
import { formatINR } from "@/lib/roles";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "LaundryConnect — Laundry Made Simple" },
      {
        name: "description",
        content:
          "Connect with trusted local laundry vendors, schedule pickup, and get your clothes cleaned and delivered to your doorstep.",
      },
      { property: "og:title", content: "LaundryConnect — Laundry Made Simple" },
      {
        property: "og:description",
        content: "Compare local laundry vendors, book a pickup slot and track your order end to end.",
      },
    ],
  }),
  component: Home,
});

function Home() {
  const { data: vendors, isLoading } = useQuery(vendorsQuery);
  const top = (vendors ?? []).slice(0, 3);

  return (
    <PublicShell>
      <section className="bg-hero">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 sm:py-24 lg:grid-cols-2">
          <div>
            <Badge variant="secondary" className="mb-4 gap-1">
              <Sparkles className="size-3" /> Multi-vendor laundry marketplace
            </Badge>
            <h1 className="text-4xl font-bold leading-[1.1] sm:text-5xl lg:text-6xl">Laundry Made Simple</h1>
            <p className="mt-5 max-w-xl text-base text-muted-foreground sm:text-lg">
              Connect with trusted local laundry vendors, schedule pickup, and get your clothes cleaned and
              delivered to your doorstep.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button size="lg" asChild>
                <Link to="/vendors">
                  Book Laundry <ArrowRight className="size-4" />
                </Link>
              </Button>
              <Button size="lg" variant="outline" asChild>
                <Link to="/vendors">Find Vendors</Link>
              </Button>
            </div>
            <dl className="mt-10 grid max-w-md grid-cols-3 gap-4">
              <Stat label="Local vendors" value={vendors ? String(vendors.length) : "—"} />
              <Stat label="Services" value="6" />
              <Stat label="Item types" value="11" />
            </dl>
          </div>

          <div className="card-surface p-6">
            <h2 className="font-display text-lg font-semibold">Why customers pick us</h2>
            <ul className="mt-4 space-y-4">
              <Feature icon={Wallet} title="Transparent pricing">
                Every price comes from the vendor's own rate card — compare before you book.
              </Feature>
              <Feature icon={CalendarClock} title="Pickup slots that fit">
                Choose a date and time slot with live capacity from the vendor.
              </Feature>
              <Feature icon={Truck} title="Tracked door-to-door">
                Delivery partners handle pickup and drop, and you follow every status change.
              </Feature>
              <Feature icon={ShieldCheck} title="Verified vendors only">
                Vendors are reviewed and approved by the platform before they can accept orders.
              </Feature>
            </ul>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-semibold sm:text-3xl">Top rated near you</h2>
            <p className="mt-2 text-sm text-muted-foreground">Approved vendors, sorted by customer rating.</p>
          </div>
          <Button variant="ghost" asChild className="hidden sm:inline-flex">
            <Link to="/vendors">
              View all <ArrowRight className="size-4" />
            </Link>
          </Button>
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {isLoading
            ? Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-44 rounded-xl" />)
            : top.map((v) => (
                <Link
                  key={v.id}
                  to="/vendors/$slug"
                  params={{ slug: v.slug }}
                  className="card-surface group p-5 transition-shadow hover:shadow-[var(--shadow-lift)]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="bg-brand flex size-10 items-center justify-center rounded-lg">
                      <WashingMachine className="size-5 text-primary-foreground" />
                    </div>
                    <span className="flex items-center gap-1 text-sm font-medium">
                      <Star className="size-4 fill-warning text-warning" />
                      {Number(v.rating).toFixed(1)}
                    </span>
                  </div>
                  <h3 className="mt-4 font-semibold group-hover:text-primary">{v.business_name}</h3>
                  <p className="text-sm text-muted-foreground">
                    {v.area}, {v.city}
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2 text-xs">
                    <Badge variant="secondary">{v.avg_turnaround_hours}h turnaround</Badge>
                    <Badge variant="secondary">Min {formatINR(Number(v.min_order_amount))}</Badge>
                  </div>
                </Link>
              ))}
        </div>
      </section>

      <section className="border-y border-border bg-card">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-16 md:grid-cols-3">
          {[
            { step: "01", title: "Pick a vendor", body: "Compare rates, ratings, turnaround time and availability." },
            { step: "02", title: "Schedule pickup", body: "Select items, services, quantity and a free pickup slot." },
            { step: "03", title: "Track & receive", body: "Follow each stage until your laundry reaches your door." },
          ].map((s) => (
            <div key={s.step}>
              <span className="text-brand font-display text-4xl font-bold">{s.step}</span>
              <h3 className="mt-3 text-lg font-semibold">{s.title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{s.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 text-center">
        <h2 className="text-2xl font-semibold sm:text-3xl">Run a laundry business?</h2>
        <p className="mx-auto mt-3 max-w-xl text-sm text-muted-foreground">
          List your shop, set your own prices for every garment and service, control daily capacity and grow with
          orders from your neighbourhood.
        </p>
        <Button className="mt-6" size="lg" asChild>
          <Link to="/auth" search={{ mode: "register" }}>
            Register as a vendor
          </Link>
        </Button>
      </section>
    </PublicShell>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-display text-2xl font-semibold">{value}</dd>
    </div>
  );
}

function Feature({
  icon: Icon,
  title,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <li className="flex gap-3">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-secondary">
        <Icon className="size-4 text-primary" />
      </span>
      <div>
        <p className="text-sm font-medium">{title}</p>
        <p className="text-sm text-muted-foreground">{children}</p>
      </div>
    </li>
  );
}

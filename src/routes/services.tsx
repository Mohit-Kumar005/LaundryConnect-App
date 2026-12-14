import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Shirt, Droplets, Wind, Sparkles, Layers, Zap, ArrowRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PublicShell } from "@/components/site/PublicShell";
import { catalogQuery, servicePriceRangeQuery } from "@/lib/queries";
import { formatINR } from "@/lib/roles";

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  Washing: Droplets,
  Ironing: Wind,
  "Washing + Ironing": Sparkles,
  "Dry Cleaning": Shirt,
  Folding: Layers,
  "Express Laundry": Zap,
};

export const Route = createFileRoute("/services")({
  head: () => ({
    meta: [
      { title: "Laundry services & price ranges | LaundryConnect" },
      {
        name: "description",
        content:
          "Washing, ironing, dry cleaning, folding and express laundry — see live price ranges across all approved LaundryConnect vendors.",
      },
      { property: "og:title", content: "Laundry services & price ranges" },
      {
        property: "og:description",
        content: "Compare washing, ironing, dry cleaning and express laundry prices from local vendors.",
      },
    ],
  }),
  component: ServicesPage,
});

function ServicesPage() {
  const { data: catalog, isLoading } = useQuery(catalogQuery);
  const { data: ranges } = useQuery(servicePriceRangeQuery);

  return (
    <PublicShell>
      <div className="border-b border-border bg-hero">
        <div className="mx-auto max-w-6xl px-4 py-12">
          <h1 className="text-3xl font-semibold sm:text-4xl">Services & pricing</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Every price shown is pulled live from vendor rate cards in the database — nothing is hard-coded.
          </p>
        </div>
      </div>

      <section className="mx-auto max-w-6xl px-4 py-10">
        <h2 className="text-xl font-semibold">Available services</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {isLoading
            ? Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-36 rounded-xl" />)
            : (catalog?.services ?? []).map((s) => {
                const Icon = ICONS[s.name] ?? Droplets;
                const range = ranges?.get(s.name);
                return (
                  <div key={s.id} className="card-surface p-5">
                    <span className="flex size-10 items-center justify-center rounded-lg bg-secondary">
                      <Icon className="size-5 text-primary" />
                    </span>
                    <h3 className="mt-4 font-semibold">{s.name}</h3>
                    <p className="mt-1 text-sm text-muted-foreground">{s.description}</p>
                    <p className="mt-3 text-sm">
                      {range ? (
                        <>
                          <span className="font-semibold">{formatINR(range.min)}</span>
                          <span className="text-muted-foreground"> – {formatINR(range.max)} per item</span>
                        </>
                      ) : (
                        <span className="text-muted-foreground">Pricing varies by vendor</span>
                      )}
                    </p>
                  </div>
                );
              })}
        </div>
      </section>

      <section className="border-y border-border bg-card">
        <div className="mx-auto max-w-6xl px-4 py-10">
          <h2 className="text-xl font-semibold">Items we handle</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Each vendor sets a separate price for every item and service combination.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            {(catalog?.items ?? []).map((i) => (
              <Badge key={i.id} variant="secondary" className="px-3 py-1.5 text-sm">
                {i.name}
              </Badge>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14 text-center">
        <h2 className="text-2xl font-semibold">Ready to compare vendors?</h2>
        <Button className="mt-5" size="lg" asChild>
          <Link to="/vendors">
            Browse vendors <ArrowRight className="size-4" />
          </Link>
        </Button>
      </section>
    </PublicShell>
  );
}

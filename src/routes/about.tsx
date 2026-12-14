import { createFileRoute } from "@tanstack/react-router";
import { Target, Layers, Database, ShieldCheck } from "lucide-react";
import { PublicShell } from "@/components/site/PublicShell";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: [
      { title: "About LaundryConnect — the local laundry marketplace" },
      {
        name: "description",
        content:
          "LaundryConnect organises the unorganised local laundry sector with transparent pricing, verified vendors, tracked delivery and fair reviews.",
      },
      { property: "og:title", content: "About LaundryConnect" },
      {
        property: "og:description",
        content: "Why we built a multi-vendor laundry marketplace and how the platform is structured.",
      },
    ],
  }),
  component: AboutPage,
});

function AboutPage() {
  return (
    <PublicShell>
      <div className="border-b border-border bg-hero">
        <div className="mx-auto max-w-6xl px-4 py-12">
          <h1 className="text-3xl font-semibold sm:text-4xl">About LaundryConnect</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            A marketplace that brings local laundry shops online without asking them to build their own software.
          </p>
        </div>
      </div>

      <div className="mx-auto max-w-3xl space-y-10 px-4 py-12">
        <section>
          <h2 className="text-xl font-semibold">The problem</h2>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            Local laundry is largely unorganised. Customers have no reliable way to compare prices, check turnaround
            times or track their clothes once handed over. Shops rely on paper slips and phone calls, and have no
            visibility into demand. Disputes have no record, and there is no neutral place to leave feedback.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-semibold">Our approach</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Point icon={Target} title="Transparent by default">
              Every price is published by the vendor and stored centrally, so customers compare like for like.
            </Point>
            <Point icon={Layers} title="Capacity aware">
              Vendors define daily and per-slot limits, so nobody books a slot the shop cannot service.
            </Point>
            <Point icon={Database} title="Server-calculated totals">
              Order totals, fees and discounts are computed on the server from database prices — never from the browser.
            </Point>
            <Point icon={ShieldCheck} title="Role-scoped access">
              Customers, vendors, delivery partners and admins each see only the data their role owns.
            </Point>
          </div>
        </section>

        <section>
          <h2 className="text-xl font-semibold">Project context</h2>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            LaundryConnect is built as a full-stack engineering project demonstrating authentication, role-based
            authorization, relational data modelling, business logic, analytics and security hardening in one coherent
            product.
          </p>
        </section>
      </div>
    </PublicShell>
  );
}

function Point({
  icon: Icon,
  title,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="card-surface p-5">
      <Icon className="size-5 text-primary" />
      <h3 className="mt-3 font-semibold">{title}</h3>
      <p className="mt-1 text-sm text-muted-foreground">{children}</p>
    </div>
  );
}

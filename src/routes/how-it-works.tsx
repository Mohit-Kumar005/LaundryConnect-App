import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, UserCheck, Store, Truck, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PublicShell } from "@/components/site/PublicShell";

export const Route = createFileRoute("/how-it-works")({
  head: () => ({
    meta: [
      { title: "How LaundryConnect works | Customers, vendors & delivery" },
      {
        name: "description",
        content:
          "Step-by-step: how customers book laundry, how vendors process orders, how delivery partners handle pickup and drop, and how admins run the marketplace.",
      },
      { property: "og:title", content: "How LaundryConnect works" },
      {
        property: "og:description",
        content: "The customer, vendor, delivery partner and admin journeys on LaundryConnect explained.",
      },
    ],
  }),
  component: HowItWorks,
});

const JOURNEYS = [
  {
    icon: UserCheck,
    role: "Customers",
    steps: [
      "Browse and compare approved vendors near you",
      "Select garments, services and quantities",
      "Pick an address and an available pickup slot",
      "Apply a coupon and choose a payment method",
      "Track the order live and review it once completed",
    ],
  },
  {
    icon: Store,
    role: "Vendors",
    steps: [
      "Register your shop and wait for admin approval",
      "Publish a price for every garment and service",
      "Set daily and per-slot capacity limits",
      "Accept orders and move them through the workflow",
      "Track earnings, ratings and demand insights",
    ],
  },
  {
    icon: Truck,
    role: "Delivery partners",
    steps: [
      "Register and get assigned pickups",
      "Collect laundry from the customer",
      "Hand it over at the vendor's shop",
      "Deliver finished laundry back to the customer",
      "Track completed tasks and earnings",
    ],
  },
  {
    icon: ShieldCheck,
    role: "Administrators",
    steps: [
      "Approve, reject or suspend vendors",
      "Manage the clothing and service catalog",
      "Create and monitor coupons",
      "Resolve complaints and moderate reviews",
      "Track platform revenue and commission",
    ],
  },
];

function HowItWorks() {
  return (
    <PublicShell>
      <div className="border-b border-border bg-hero">
        <div className="mx-auto max-w-6xl px-4 py-12">
          <h1 className="text-3xl font-semibold sm:text-4xl">How it works</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            LaundryConnect links four roles into one continuous workflow — from booking to doorstep delivery.
          </p>
        </div>
      </div>

      <div className="mx-auto grid max-w-6xl gap-5 px-4 py-12 md:grid-cols-2">
        {JOURNEYS.map((j) => (
          <div key={j.role} className="card-surface p-6">
            <span className="flex size-10 items-center justify-center rounded-lg bg-secondary">
              <j.icon className="size-5 text-primary" />
            </span>
            <h2 className="mt-4 text-lg font-semibold">{j.role}</h2>
            <ol className="mt-4 space-y-3">
              {j.steps.map((s, i) => (
                <li key={s} className="flex gap-3 text-sm">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                    {i + 1}
                  </span>
                  <span className="text-muted-foreground">{s}</span>
                </li>
              ))}
            </ol>
          </div>
        ))}
      </div>

      <div className="mx-auto max-w-6xl px-4 pb-16 text-center">
        <Button size="lg" asChild>
          <Link to="/auth" search={{ mode: "register" }}>
            Create your account <ArrowRight className="size-4" />
          </Link>
        </Button>
      </div>
    </PublicShell>
  );
}

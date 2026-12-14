import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { WashingMachine } from "lucide-react";
import { SiteHeader } from "./SiteHeader";

export function PublicShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="flex-1">{children}</main>
      <footer className="border-t border-border bg-card">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="bg-brand flex size-8 items-center justify-center rounded-lg">
                <WashingMachine className="size-4 text-primary-foreground" />
              </span>
              <span className="font-display font-semibold">LaundryConnect</span>
            </div>
            <p className="mt-3 text-sm text-muted-foreground">
              A multi-vendor laundry marketplace connecting customers, local vendors and delivery partners.
            </p>
          </div>
          <FooterCol
            title="Platform"
            links={[
              { to: "/vendors", label: "Browse vendors" },
              { to: "/services", label: "Services & pricing" },
              { to: "/how-it-works", label: "How it works" },
            ]}
          />
          <FooterCol
            title="Company"
            links={[
              { to: "/about", label: "About us" },
              { to: "/contact", label: "Contact" },
            ]}
          />
          <FooterCol
            title="Account"
            links={[
              { to: "/auth", label: "Login" },
              { to: "/auth", label: "Create account" },
            ]}
          />
        </div>
        <div className="border-t border-border py-5 text-center text-xs text-muted-foreground">
          © {new Date().getFullYear()} LaundryConnect. Academic project demonstration.
        </div>
      </footer>
    </div>
  );
}

function FooterCol({
  title,
  links,
}: {
  title: string;
  links: { to: string; label: string }[];
}) {
  return (
    <div>
      <h4 className="text-sm font-semibold">{title}</h4>
      <ul className="mt-3 space-y-2">
        {links.map((l) => (
          <li key={l.label}>
            <Link to={l.to} className="text-sm text-muted-foreground transition-colors hover:text-foreground">
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

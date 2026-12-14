export type AppRole = "customer" | "vendor" | "delivery" | "admin";

export const ROLE_LABELS: Record<AppRole, string> = {
  customer: "Customer",
  vendor: "Laundry Vendor",
  delivery: "Delivery Partner",
  admin: "Administrator",
};

export const SIGNUP_ROLES: AppRole[] = ["customer", "vendor", "delivery"];

/** Landing page for each role after sign-in. */
export function dashboardPathFor(roles: AppRole[]): string {
  if (roles.includes("admin")) return "/admin";
  if (roles.includes("vendor")) return "/vendor";
  if (roles.includes("delivery")) return "/delivery";
  return "/dashboard";
}

export function formatINR(value: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);
}

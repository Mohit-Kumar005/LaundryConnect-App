import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface VendorRow {
  id: string;
  business_name: string;
  slug: string;
  description: string | null;
  city: string;
  area: string | null;
  address_line: string | null;
  latitude: number | null;
  longitude: number | null;
  phone: string | null;
  rating: number;
  rating_count: number;
  completed_orders: number;
  min_order_amount: number;
  avg_turnaround_hours: number;
  offers_pickup: boolean;
  offers_delivery: boolean;
  express_available: boolean;
  pickup_fee: number;
  delivery_fee: number;
  express_fee: number;
  max_orders_per_day: number;
  max_orders_per_slot: number;
  opens_at: string;
  closes_at: string;
  status: string;
  working_days: number[] | null;
}

const VENDOR_COLUMNS =
  "id, business_name, slug, description, city, area, address_line, latitude, longitude, phone, rating, rating_count, completed_orders, min_order_amount, avg_turnaround_hours, offers_pickup, offers_delivery, express_available, pickup_fee, delivery_fee, express_fee, max_orders_per_day, max_orders_per_slot, opens_at, closes_at, status, working_days";

export const vendorsQuery = queryOptions({
  queryKey: ["vendors", "approved"],
  queryFn: async (): Promise<VendorRow[]> => {
    const { data, error } = await supabase
      .from("vendors")
      .select(VENDOR_COLUMNS)
      .eq("status", "APPROVED")
      .order("rating", { ascending: false });
    if (error) throw error;
    return (data ?? []) as unknown as VendorRow[];
  },
});

export const vendorBySlugQuery = (slug: string) =>
  queryOptions({
    queryKey: ["vendor", slug],
    queryFn: async (): Promise<VendorRow | null> => {
      const { data, error } = await supabase
        .from("vendors")
        .select(VENDOR_COLUMNS)
        .eq("slug", slug)
        .maybeSingle();
      if (error) throw error;
      return (data as unknown as VendorRow) ?? null;
    },
  });

export interface PriceRow {
  id: string;
  price: number;
  processing_hours: number;
  clothing_item_id: string;
  service_id: string;
  clothing_items: { name: string } | null;
  services: { name: string } | null;
}

export const vendorPricesQuery = (vendorId: string) =>
  queryOptions({
    queryKey: ["vendor-prices", vendorId],
    queryFn: async (): Promise<PriceRow[]> => {
      const { data, error } = await supabase
        .from("vendor_prices")
        .select("id, price, processing_hours, clothing_item_id, service_id, clothing_items(name), services(name)")
        .eq("vendor_id", vendorId)
        .eq("is_active", true);
      if (error) throw error;
      return (data ?? []) as unknown as PriceRow[];
    },
  });

export const catalogQuery = queryOptions({
  queryKey: ["catalog"],
  queryFn: async () => {
    const [items, services] = await Promise.all([
      supabase.from("clothing_items").select("id, name, sort_order").order("sort_order"),
      supabase.from("services").select("id, name, description, sort_order").order("sort_order"),
    ]);
    if (items.error) throw items.error;
    if (services.error) throw services.error;
    return { items: items.data ?? [], services: services.data ?? [] };
  },
});

/** Cheapest price across all approved vendors, per service. Used on /services. */
export const servicePriceRangeQuery = queryOptions({
  queryKey: ["service-price-range"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("vendor_prices")
      .select("price, services(name)")
      .eq("is_active", true);
    if (error) throw error;
    const map = new Map<string, { min: number; max: number }>();
    for (const row of (data ?? []) as unknown as { price: number; services: { name: string } | null }[]) {
      const name = row.services?.name;
      if (!name) continue;
      const cur = map.get(name);
      if (!cur) map.set(name, { min: row.price, max: row.price });
      else map.set(name, { min: Math.min(cur.min, row.price), max: Math.max(cur.max, row.price) });
    }
    return map;
  },
});

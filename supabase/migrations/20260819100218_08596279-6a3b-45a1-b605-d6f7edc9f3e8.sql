
CREATE TYPE public.order_status AS ENUM ('PENDING','ACCEPTED','REJECTED','PICKED_UP','IN_PROCESS','READY','OUT_FOR_DELIVERY','DELIVERED','CANCELLED');
CREATE TYPE public.payment_method AS ENUM ('COD','ONLINE');
CREATE TYPE public.payment_status AS ENUM ('PENDING','PAID','REFUNDED','FAILED');

CREATE SEQUENCE public.order_number_seq START 1001;

CREATE TABLE public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number text NOT NULL UNIQUE DEFAULT ('LC-' || nextval('public.order_number_seq')::text),
  customer_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  vendor_id uuid NOT NULL REFERENCES public.vendors(id) ON DELETE RESTRICT,
  delivery_partner_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  address_id uuid REFERENCES public.addresses(id) ON DELETE SET NULL,
  address_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  pickup_date date NOT NULL,
  pickup_slot text NOT NULL,
  delivery_date date,
  delivery_slot text,
  is_express boolean NOT NULL DEFAULT false,
  items_total numeric NOT NULL DEFAULT 0,
  pickup_fee numeric NOT NULL DEFAULT 0,
  delivery_fee numeric NOT NULL DEFAULT 0,
  express_fee numeric NOT NULL DEFAULT 0,
  total_amount numeric NOT NULL DEFAULT 0,
  payment_method public.payment_method NOT NULL DEFAULT 'COD',
  payment_status public.payment_status NOT NULL DEFAULT 'PENDING',
  status public.order_status NOT NULL DEFAULT 'PENDING',
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.orders TO authenticated;
GRANT ALL ON public.orders TO service_role;
GRANT USAGE ON SEQUENCE public.order_number_seq TO authenticated, service_role;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

CREATE POLICY orders_customer_select ON public.orders FOR SELECT TO authenticated
  USING (customer_id = auth.uid() OR public.owns_vendor(vendor_id) OR delivery_partner_id = auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE POLICY orders_customer_insert ON public.orders FOR INSERT TO authenticated
  WITH CHECK (customer_id = auth.uid() AND status = 'PENDING');
CREATE POLICY orders_update ON public.orders FOR UPDATE TO authenticated
  USING (customer_id = auth.uid() OR public.owns_vendor(vendor_id) OR delivery_partner_id = auth.uid() OR public.has_role(auth.uid(),'admin'))
  WITH CHECK (customer_id = auth.uid() OR public.owns_vendor(vendor_id) OR delivery_partner_id = auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE POLICY orders_admin_delete ON public.orders FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(),'admin'));

CREATE TRIGGER orders_updated BEFORE UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX idx_orders_customer ON public.orders(customer_id);
CREATE INDEX idx_orders_vendor ON public.orders(vendor_id);
CREATE INDEX idx_orders_pickup ON public.orders(vendor_id, pickup_date, pickup_slot);

CREATE OR REPLACE FUNCTION public.can_access_order(_order_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.orders o
    WHERE o.id = _order_id
      AND (o.customer_id = auth.uid() OR public.owns_vendor(o.vendor_id)
           OR o.delivery_partner_id = auth.uid() OR public.has_role(auth.uid(),'admin'))
  );
$$;
REVOKE EXECUTE ON FUNCTION public.can_access_order(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_access_order(uuid) TO authenticated, service_role;

CREATE TABLE public.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  clothing_item_id uuid NOT NULL REFERENCES public.clothing_items(id),
  service_id uuid NOT NULL REFERENCES public.services(id),
  item_name text NOT NULL,
  service_name text NOT NULL,
  quantity integer NOT NULL DEFAULT 1,
  unit_price numeric NOT NULL,
  line_total numeric NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.order_items TO authenticated;
GRANT ALL ON public.order_items TO service_role;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY order_items_access ON public.order_items FOR ALL TO authenticated
  USING (public.can_access_order(order_id)) WITH CHECK (public.can_access_order(order_id));

CREATE TABLE public.order_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  status public.order_status NOT NULL,
  changed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.order_status_history TO authenticated;
GRANT ALL ON public.order_status_history TO service_role;
ALTER TABLE public.order_status_history ENABLE ROW LEVEL SECURITY;
CREATE POLICY order_history_select ON public.order_status_history FOR SELECT TO authenticated
  USING (public.can_access_order(order_id));
CREATE POLICY order_history_insert ON public.order_status_history FOR INSERT TO authenticated
  WITH CHECK (public.can_access_order(order_id) AND changed_by = auth.uid());

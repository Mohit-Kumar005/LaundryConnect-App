-- ENUMS
CREATE TYPE public.app_role AS ENUM ('customer','vendor','delivery','admin');
CREATE TYPE public.vendor_status AS ENUM ('PENDING','APPROVED','REJECTED','SUSPENDED');

-- updated_at helper
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

-- PROFILES
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL DEFAULT '',
  phone TEXT,
  avatar_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- USER ROLES
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role);
$$;

CREATE POLICY "profiles_select_own" ON public.profiles FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "profiles_insert_own" ON public.profiles FOR INSERT TO authenticated
  WITH CHECK (id = auth.uid());
CREATE POLICY "profiles_update_own" ON public.profiles FOR UPDATE TO authenticated
  USING (id = auth.uid() OR public.has_role(auth.uid(),'admin'))
  WITH CHECK (id = auth.uid() OR public.has_role(auth.uid(),'admin'));

CREATE POLICY "user_roles_select_own" ON public.user_roles FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "user_roles_admin_all" ON public.user_roles FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));

-- signup trigger: create profile + assign requested non-admin role
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE requested TEXT;
BEGIN
  INSERT INTO public.profiles (id, full_name, phone)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name',''), NEW.raw_user_meta_data->>'phone')
  ON CONFLICT (id) DO NOTHING;

  requested := COALESCE(NEW.raw_user_meta_data->>'role','customer');
  IF requested NOT IN ('customer','vendor','delivery') THEN
    requested := 'customer';
  END IF;
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, requested::public.app_role)
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END; $$;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ADDRESSES
CREATE TABLE public.addresses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  label TEXT NOT NULL DEFAULT 'Home',
  line1 TEXT NOT NULL,
  line2 TEXT,
  city TEXT NOT NULL,
  state TEXT,
  pincode TEXT NOT NULL,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  is_default BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.addresses TO authenticated;
GRANT ALL ON public.addresses TO service_role;
ALTER TABLE public.addresses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "addresses_own" ON public.addresses FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- VENDORS
CREATE TABLE public.vendors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  business_name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT,
  logo_url TEXT,
  phone TEXT,
  city TEXT NOT NULL,
  area TEXT,
  address_line TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  status public.vendor_status NOT NULL DEFAULT 'PENDING',
  rating NUMERIC(3,2) NOT NULL DEFAULT 0,
  rating_count INTEGER NOT NULL DEFAULT 0,
  completed_orders INTEGER NOT NULL DEFAULT 0,
  min_order_amount NUMERIC(10,2) NOT NULL DEFAULT 0,
  max_orders_per_day INTEGER NOT NULL DEFAULT 20,
  max_orders_per_slot INTEGER NOT NULL DEFAULT 5,
  avg_turnaround_hours INTEGER NOT NULL DEFAULT 24,
  offers_pickup BOOLEAN NOT NULL DEFAULT true,
  offers_delivery BOOLEAN NOT NULL DEFAULT true,
  express_available BOOLEAN NOT NULL DEFAULT true,
  pickup_fee NUMERIC(10,2) NOT NULL DEFAULT 0,
  delivery_fee NUMERIC(10,2) NOT NULL DEFAULT 0,
  express_fee NUMERIC(10,2) NOT NULL DEFAULT 0,
  working_days SMALLINT[] NOT NULL DEFAULT '{1,2,3,4,5,6}',
  opens_at TIME NOT NULL DEFAULT '08:00',
  closes_at TIME NOT NULL DEFAULT '20:00',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.vendors TO authenticated;
GRANT SELECT ON public.vendors TO anon;
GRANT ALL ON public.vendors TO service_role;
ALTER TABLE public.vendors ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER vendors_updated BEFORE UPDATE ON public.vendors FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE POLICY "vendors_public_read" ON public.vendors FOR SELECT TO anon, authenticated
  USING (status = 'APPROVED');
CREATE POLICY "vendors_owner_read" ON public.vendors FOR SELECT TO authenticated
  USING (owner_id = auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "vendors_owner_insert" ON public.vendors FOR INSERT TO authenticated
  WITH CHECK (owner_id = auth.uid() AND status = 'PENDING');
CREATE POLICY "vendors_owner_update" ON public.vendors FOR UPDATE TO authenticated
  USING (owner_id = auth.uid() OR public.has_role(auth.uid(),'admin'))
  WITH CHECK (owner_id = auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "vendors_admin_delete" ON public.vendors FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(),'admin'));

CREATE OR REPLACE FUNCTION public.owns_vendor(_vendor_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = _vendor_id AND v.owner_id = auth.uid());
$$;

-- CATALOG
CREATE TABLE public.clothing_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  icon TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE public.services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  description TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.clothing_items, public.services TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.clothing_items, public.services TO authenticated;
GRANT ALL ON public.clothing_items, public.services TO service_role;
ALTER TABLE public.clothing_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
CREATE POLICY "clothing_public_read" ON public.clothing_items FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "clothing_admin_write" ON public.clothing_items FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "services_public_read" ON public.services FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "services_admin_write" ON public.services FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));

-- VENDOR PRICES
CREATE TABLE public.vendor_prices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id UUID NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
  clothing_item_id UUID NOT NULL REFERENCES public.clothing_items(id) ON DELETE CASCADE,
  service_id UUID NOT NULL REFERENCES public.services(id) ON DELETE CASCADE,
  price NUMERIC(10,2) NOT NULL CHECK (price >= 0),
  processing_hours INTEGER NOT NULL DEFAULT 24,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (vendor_id, clothing_item_id, service_id)
);
GRANT SELECT ON public.vendor_prices TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.vendor_prices TO authenticated;
GRANT ALL ON public.vendor_prices TO service_role;
ALTER TABLE public.vendor_prices ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER vendor_prices_updated BEFORE UPDATE ON public.vendor_prices FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE POLICY "vendor_prices_public_read" ON public.vendor_prices FOR SELECT TO anon, authenticated
  USING (EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = vendor_id AND v.status = 'APPROVED'));
CREATE POLICY "vendor_prices_owner_read" ON public.vendor_prices FOR SELECT TO authenticated
  USING (public.owns_vendor(vendor_id) OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "vendor_prices_owner_write" ON public.vendor_prices FOR ALL TO authenticated
  USING (public.owns_vendor(vendor_id) OR public.has_role(auth.uid(),'admin'))
  WITH CHECK (public.owns_vendor(vendor_id) OR public.has_role(auth.uid(),'admin'));

-- SEED CATALOG
INSERT INTO public.clothing_items (name, icon, sort_order) VALUES
  ('Shirt','shirt',1),('T-Shirt','shirt',2),('Pant','shirt',3),('Jeans','shirt',4),
  ('Kurta','shirt',5),('Saree','shirt',6),('Bedsheet','bed',7),('Blanket','bed',8),
  ('Jacket','shirt',9),('Suit','shirt',10),('Other',' package',11);

INSERT INTO public.services (name, description, sort_order) VALUES
  ('Washing','Machine wash with detergent',1),
  ('Ironing','Steam press only',2),
  ('Washing + Ironing','Wash then press',3),
  ('Dry Cleaning','Professional solvent cleaning',4),
  ('Folding','Neat folding and packing',5),
  ('Express Laundry','Priority same-day handling',6);REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.update_updated_at_column() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.owns_vendor(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated;
GRANT EXECUTE ON FUNCTION public.owns_vendor(uuid) TO authenticated;INSERT INTO public.vendors (business_name, slug, description, phone, city, area, address_line, latitude, longitude, status, rating, rating_count, completed_orders, min_order_amount, max_orders_per_day, max_orders_per_slot, avg_turnaround_hours, pickup_fee, delivery_fee, express_fee, opens_at, closes_at) VALUES
('SparkleWash Laundry','sparklewash','Premium wash & fold with eco-friendly detergents. Trusted by 2000+ households.','9876543210','Bengaluru','Koramangala','12, 5th Block, Koramangala',12.9352,77.6245,'APPROVED',4.8,214,1320,149,30,6,24,20,25,60,'08:00','21:00'),
('FreshFold Laundry Co.','freshfold','Affordable everyday laundry with same-day ironing service.','9876543211','Bengaluru','Indiranagar','44, 100 Feet Road, Indiranagar',12.9719,77.6412,'APPROVED',4.5,168,940,99,25,5,36,0,20,50,'07:30','20:30'),
('Royal Dry Cleaners','royal-dry-cleaners','Specialists in dry cleaning sarees, suits and delicate fabrics.','9876543212','Bengaluru','Jayanagar','8, 4th Block, Jayanagar',12.9250,77.5938,'APPROVED',4.7,301,2110,199,20,4,48,30,30,80,'09:00','20:00'),
('QuickClean Express','quickclean-express','Express laundry in under 12 hours. Perfect for busy professionals.','9876543213','Bengaluru','HSR Layout','21, Sector 2, HSR Layout',12.9121,77.6446,'APPROVED',4.3,89,410,79,40,8,12,15,15,40,'06:00','22:00');

WITH base(item, washing, ironing, combo, dry, folding, express) AS (
  VALUES ('Shirt',20,10,28,60,8,45),
         ('T-Shirt',18,9,25,55,8,40),
         ('Pant',30,15,40,80,10,60),
         ('Jeans',35,18,48,90,10,70),
         ('Kurta',25,12,34,70,9,55),
         ('Saree',60,30,80,150,15,110),
         ('Bedsheet',50,25,68,120,15,95),
         ('Blanket',90,40,120,200,20,160),
         ('Jacket',70,35,95,180,18,140),
         ('Suit',110,50,150,250,25,200),
         ('Other',40,20,55,100,12,80)
), mult(slug, m, hours) AS (
  VALUES ('sparklewash',1.10,24),('freshfold',0.90,36),('royal-dry-cleaners',1.25,48),('quickclean-express',1.00,12)
)
INSERT INTO public.vendor_prices (vendor_id, clothing_item_id, service_id, price, processing_hours)
SELECT v.id, ci.id, s.id,
  ROUND((CASE s.name
    WHEN 'Washing' THEN b.washing
    WHEN 'Ironing' THEN b.ironing
    WHEN 'Washing + Ironing' THEN b.combo
    WHEN 'Dry Cleaning' THEN b.dry
    WHEN 'Folding' THEN b.folding
    ELSE b.express END) * mult.m),
  CASE WHEN s.name = 'Express Laundry' THEN GREATEST(6, mult.hours / 2) ELSE mult.hours END
FROM base b
JOIN public.clothing_items ci ON ci.name = b.item
CROSS JOIN public.services s
JOIN mult ON true
JOIN public.vendors v ON v.slug = mult.slug;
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

CREATE OR REPLACE FUNCTION public.vendor_slot_load(_vendor_id uuid, _date date)
RETURNS TABLE (pickup_slot text, booked bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT o.pickup_slot, count(*)::bigint
  FROM public.orders o
  WHERE o.vendor_id = _vendor_id
    AND o.pickup_date = _date
    AND o.status NOT IN ('CANCELLED','REJECTED')
  GROUP BY o.pickup_slot;
$$;
REVOKE EXECUTE ON FUNCTION public.vendor_slot_load(uuid, date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.vendor_slot_load(uuid, date) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.log_order_status()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' OR NEW.status IS DISTINCT FROM OLD.status THEN
    INSERT INTO public.order_status_history (order_id, status, changed_by)
    VALUES (NEW.id, NEW.status, auth.uid());
  END IF;
  RETURN NEW;
END; $$;
REVOKE EXECUTE ON FUNCTION public.log_order_status() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER orders_status_logged
AFTER INSERT OR UPDATE OF status ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.log_order_status();
REVOKE EXECUTE ON FUNCTION public.vendor_slot_load(uuid, date) FROM anon;-- Delivery partners may browse unclaimed jobs
CREATE POLICY orders_delivery_pool_select ON public.orders
FOR SELECT TO authenticated
USING (
  delivery_partner_id IS NULL
  AND status IN ('ACCEPTED','READY')
  AND public.has_role(auth.uid(), 'delivery')
);

-- Delivery partners may claim an unclaimed job for themselves
CREATE POLICY orders_delivery_claim ON public.orders
FOR UPDATE TO authenticated
USING (
  delivery_partner_id IS NULL
  AND status IN ('ACCEPTED','READY')
  AND public.has_role(auth.uid(), 'delivery')
)
WITH CHECK (
  delivery_partner_id = auth.uid()
  AND public.has_role(auth.uid(), 'delivery')
);CREATE TABLE public.reviews (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  order_id UUID NOT NULL UNIQUE REFERENCES public.orders(id) ON DELETE CASCADE,
  vendor_id UUID NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX reviews_vendor_idx ON public.reviews(vendor_id);

GRANT SELECT ON public.reviews TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.reviews TO authenticated;
GRANT ALL ON public.reviews TO service_role;

ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;

CREATE POLICY "reviews_public_select" ON public.reviews FOR SELECT USING (true);

CREATE POLICY "reviews_customer_insert" ON public.reviews FOR INSERT TO authenticated
WITH CHECK (
  customer_id = auth.uid()
  AND EXISTS (
    SELECT 1 FROM public.orders o
    WHERE o.id = order_id AND o.customer_id = auth.uid()
      AND o.vendor_id = reviews.vendor_id AND o.status = 'DELIVERED'
  )
);

CREATE POLICY "reviews_customer_update" ON public.reviews FOR UPDATE TO authenticated
USING (customer_id = auth.uid()) WITH CHECK (customer_id = auth.uid());

CREATE POLICY "reviews_customer_delete" ON public.reviews FOR DELETE TO authenticated
USING (customer_id = auth.uid());

CREATE TRIGGER reviews_set_updated_at BEFORE UPDATE ON public.reviews
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE FUNCTION public.sync_vendor_rating()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id UUID := COALESCE(NEW.vendor_id, OLD.vendor_id);
BEGIN
  UPDATE public.vendors v
  SET rating = COALESCE((SELECT ROUND(AVG(r.rating)::numeric, 2) FROM public.reviews r WHERE r.vendor_id = v_id), 0),
      rating_count = (SELECT COUNT(*) FROM public.reviews r WHERE r.vendor_id = v_id)
  WHERE v.id = v_id;
  RETURN NULL;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.sync_vendor_rating() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER reviews_sync_rating
AFTER INSERT OR UPDATE OR DELETE ON public.reviews
FOR EACH ROW EXECUTE FUNCTION public.sync_vendor_rating();ALTER TABLE public.orders REPLICA IDENTITY FULL;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'orders'
  ) THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.orders';
  END IF;
END $$;ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS cancellation_reason TEXT,
  ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS cancelled_by UUID;

CREATE OR REPLACE FUNCTION public.guard_order_cancellation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'CANCELLED' AND OLD.status IS DISTINCT FROM 'CANCELLED' THEN
    IF auth.uid() = OLD.customer_id
       AND NOT public.owns_vendor(OLD.vendor_id)
       AND NOT public.has_role(auth.uid(), 'admin') THEN
      IF OLD.status NOT IN ('PENDING','ACCEPTED') THEN
        RAISE EXCEPTION 'This order can no longer be cancelled';
      END IF;
    END IF;
    NEW.cancelled_at := COALESCE(NEW.cancelled_at, now());
    NEW.cancelled_by := COALESCE(NEW.cancelled_by, auth.uid());
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS orders_guard_cancel ON public.orders;
CREATE TRIGGER orders_guard_cancel
BEFORE UPDATE ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.guard_order_cancellation();REVOKE EXECUTE ON FUNCTION public.guard_order_cancellation() FROM anon, authenticated, public;
REVOKE EXECUTE ON FUNCTION public.log_order_status() FROM anon, authenticated, public;
REVOKE EXECUTE ON FUNCTION public.sync_vendor_rating() FROM anon, authenticated, public;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM anon, authenticated, public;
REVOKE EXECUTE ON FUNCTION public.update_updated_at_column() FROM anon, authenticated, public;CREATE TABLE public.contact_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 100),
  email text NOT NULL CHECK (char_length(email) <= 255),
  message text NOT NULL CHECK (char_length(message) BETWEEN 10 AND 1000),
  is_resolved boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT INSERT ON public.contact_messages TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.contact_messages TO authenticated;
GRANT ALL ON public.contact_messages TO service_role;
ALTER TABLE public.contact_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY contact_insert_any ON public.contact_messages FOR INSERT TO anon, authenticated WITH CHECK (is_resolved = false);
CREATE POLICY contact_admin_select ON public.contact_messages FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE POLICY contact_admin_update ON public.contact_messages FOR UPDATE TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY contact_admin_delete ON public.contact_messages FOR DELETE TO authenticated USING (public.has_role(auth.uid(),'admin'));ALTER TABLE public.reviews ADD COLUMN vendor_reply text, ADD COLUMN replied_at timestamptz;
ALTER TABLE public.reviews ADD CONSTRAINT reviews_reply_len CHECK (vendor_reply IS NULL OR char_length(vendor_reply) <= 1000);

CREATE POLICY reviews_vendor_reply ON public.reviews FOR UPDATE TO authenticated
  USING (public.owns_vendor(vendor_id)) WITH CHECK (public.owns_vendor(vendor_id));

CREATE OR REPLACE FUNCTION public.guard_review_update()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() = OLD.customer_id THEN
    NEW.vendor_reply := OLD.vendor_reply;
    NEW.replied_at := OLD.replied_at;
  ELSIF public.owns_vendor(OLD.vendor_id) THEN
    NEW.rating := OLD.rating;
    NEW.comment := OLD.comment;
    NEW.customer_id := OLD.customer_id;
    NEW.order_id := OLD.order_id;
    NEW.vendor_id := OLD.vendor_id;
    IF NEW.vendor_reply IS DISTINCT FROM OLD.vendor_reply THEN
      NEW.replied_at := CASE WHEN NEW.vendor_reply IS NULL THEN NULL ELSE now() END;
    END IF;
  END IF;
  RETURN NEW;
END; $$;
REVOKE EXECUTE ON FUNCTION public.guard_review_update() FROM public, anon, authenticated;
CREATE TRIGGER reviews_guard_update BEFORE UPDATE ON public.reviews FOR EACH ROW EXECUTE FUNCTION public.guard_review_update();ALTER TABLE public.orders ADD COLUMN payout_settled_at timestamptz;CREATE POLICY "Shops and couriers see their customers" ON public.profiles FOR SELECT TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.orders o
  WHERE o.customer_id = profiles.id
    AND (public.owns_vendor(o.vendor_id) OR o.delivery_partner_id = auth.uid())
));ALTER TABLE public.addresses
  ADD CONSTRAINT addresses_pincode_format CHECK (pincode ~ '^[1-9][0-9]{5}$') NOT VALID,
  ADD CONSTRAINT addresses_lengths CHECK (char_length(line1) BETWEEN 3 AND 200 AND char_length(city) BETWEEN 2 AND 60 AND char_length(label) <= 30 AND coalesce(char_length(line2),0) <= 200 AND coalesce(char_length(state),0) <= 60) NOT VALID;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_phone_format CHECK (phone IS NULL OR phone ~ '^[0-9+\- ]{7,15}$') NOT VALID,
  ADD CONSTRAINT profiles_name_length CHECK (char_length(full_name) <= 100) NOT VALID;
ALTER TABLE public.vendors
  ADD CONSTRAINT vendors_sane_values CHECK (char_length(business_name) BETWEEN 2 AND 100 AND pickup_fee >= 0 AND delivery_fee >= 0 AND express_fee >= 0 AND min_order_amount >= 0 AND max_orders_per_day >= 1 AND max_orders_per_slot >= 1 AND avg_turnaround_hours BETWEEN 1 AND 240) NOT VALID;
-- === Drizzle-era migrations missing from supabase/migrations ===
ALTER TABLE public.orders
  ADD COLUMN razorpay_order_id text,
  ADD COLUMN razorpay_payment_id text,
  ADD COLUMN razorpay_signature text;
CREATE UNIQUE INDEX idx_orders_razorpay_order_id ON public.orders(razorpay_order_id) WHERE razorpay_order_id IS NOT NULL;
CREATE INDEX idx_orders_razorpay_payment_id ON public.orders(razorpay_payment_id) WHERE razorpay_payment_id IS NOT NULL;

ALTER TABLE public.addresses
  ADD CONSTRAINT addresses_lat_range CHECK (latitude IS NULL OR (latitude BETWEEN -90 AND 90)) NOT VALID,
  ADD CONSTRAINT addresses_lng_range CHECK (longitude IS NULL OR (longitude BETWEEN -180 AND 180)) NOT VALID;
ALTER TABLE public.vendors
  ADD CONSTRAINT vendors_lat_range CHECK (latitude IS NULL OR (latitude BETWEEN -90 AND 90)) NOT VALID,
  ADD CONSTRAINT vendors_lng_range CHECK (longitude IS NULL OR (longitude BETWEEN -180 AND 180)) NOT VALID;

CREATE TYPE public.coupon_type AS ENUM ('PERCENT', 'FIXED');
CREATE TABLE public.coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  type public.coupon_type NOT NULL,
  value numeric NOT NULL,
  min_order_amount numeric NOT NULL DEFAULT 0,
  max_discount numeric,
  expires_at timestamptz,
  usage_limit integer,
  used_count integer NOT NULL DEFAULT 0,
  vendor_id uuid REFERENCES public.vendors(id) ON DELETE CASCADE,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT coupons_sane_values CHECK (
    char_length(code) BETWEEN 3 AND 32
    AND code ~ '^[A-Z0-9_-]+$'
    AND value > 0
    AND (type <> 'PERCENT' OR value <= 100)
    AND min_order_amount >= 0
    AND (max_discount IS NULL OR max_discount > 0)
    AND (usage_limit IS NULL OR usage_limit > 0)
    AND used_count >= 0
  )
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.coupons TO authenticated;
GRANT ALL ON public.coupons TO service_role;
ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;
CREATE POLICY coupons_admin_all ON public.coupons FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE TRIGGER coupons_updated BEFORE UPDATE ON public.coupons
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.orders
  ADD COLUMN coupon_id uuid REFERENCES public.coupons(id) ON DELETE SET NULL,
  ADD COLUMN discount_amount numeric NOT NULL DEFAULT 0,
  ADD CONSTRAINT orders_discount_sane CHECK (discount_amount >= 0 AND discount_amount <= items_total + pickup_fee + delivery_fee + express_fee) NOT VALID;

CREATE OR REPLACE FUNCTION public.redeem_coupon(_coupon_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE updated_rows integer;
BEGIN
  UPDATE public.coupons SET used_count = used_count + 1
  WHERE id = _coupon_id AND is_active AND (usage_limit IS NULL OR used_count < usage_limit);
  GET DIAGNOSTICS updated_rows = ROW_COUNT;
  RETURN updated_rows = 1;
END; $$;
REVOKE EXECUTE ON FUNCTION public.redeem_coupon(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.redeem_coupon(uuid) TO authenticated, service_role;

CREATE TABLE public.vendor_holidays (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id uuid NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
  holiday_date date NOT NULL,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (vendor_id, holiday_date)
);
GRANT SELECT ON public.vendor_holidays TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.vendor_holidays TO authenticated;
GRANT ALL ON public.vendor_holidays TO service_role;
ALTER TABLE public.vendor_holidays ENABLE ROW LEVEL SECURITY;
CREATE POLICY vendor_holidays_public_read ON public.vendor_holidays FOR SELECT TO anon, authenticated
  USING (EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = vendor_holidays.vendor_id AND v.status = 'APPROVED'::public.vendor_status));
CREATE POLICY vendor_holidays_owner_read ON public.vendor_holidays FOR SELECT TO authenticated
  USING (public.owns_vendor(vendor_id) OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY vendor_holidays_owner_write ON public.vendor_holidays FOR INSERT TO authenticated
  WITH CHECK (public.owns_vendor(vendor_id));
CREATE POLICY vendor_holidays_owner_update ON public.vendor_holidays FOR UPDATE TO authenticated
  USING (public.owns_vendor(vendor_id)) WITH CHECK (public.owns_vendor(vendor_id));
CREATE POLICY vendor_holidays_owner_delete ON public.vendor_holidays FOR DELETE TO authenticated
  USING (public.owns_vendor(vendor_id));

CREATE OR REPLACE FUNCTION public.vendor_is_open(_vendor_id uuid, _date date)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = _vendor_id AND v.status = 'APPROVED'::public.vendor_status)
    AND EXTRACT(ISODOW FROM _date)::smallint = ANY (
      COALESCE((SELECT working_days FROM public.vendors WHERE id = _vendor_id), '{}'::smallint[])
    )
    AND NOT EXISTS (
      SELECT 1 FROM public.vendor_holidays h WHERE h.vendor_id = _vendor_id AND h.holiday_date = _date
    );
$$;
GRANT EXECUTE ON FUNCTION public.vendor_is_open(uuid, date) TO anon, authenticated, service_role;

-- === Notifications (referenced by app code, never migrated) ===
CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  order_id uuid REFERENCES public.orders(id) ON DELETE CASCADE,
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_notifications_user ON public.notifications(user_id, created_at DESC);
GRANT SELECT, UPDATE ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY notifications_select_own ON public.notifications FOR SELECT TO authenticated
  USING (user_id = auth.uid());
CREATE POLICY notifications_update_own ON public.notifications FOR UPDATE TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- Notify customer on order status change; notify shop owner on new order
CREATE OR REPLACE FUNCTION public.notify_order_status()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_owner uuid;
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT owner_id INTO v_owner FROM public.vendors WHERE id = NEW.vendor_id;
    IF v_owner IS NOT NULL THEN
      INSERT INTO public.notifications (user_id, order_id, title, body)
      VALUES (v_owner, NEW.id, 'New order received', 'Order ' || NEW.order_number || ' is waiting for your acceptance.');
    END IF;
    RETURN NEW;
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    INSERT INTO public.notifications (user_id, order_id, title, body)
    VALUES (NEW.customer_id, NEW.id, 'Order ' || NEW.order_number || ' updated',
      'Status changed to ' || replace(NEW.status::text, '_', ' ') || '.');
    IF NEW.delivery_partner_id IS NOT NULL AND NEW.delivery_partner_id IS DISTINCT FROM OLD.delivery_partner_id THEN
      INSERT INTO public.notifications (user_id, order_id, title, body)
      VALUES (NEW.delivery_partner_id, NEW.id, 'New delivery task', 'You claimed order ' || NEW.order_number || '.');
    END IF;
  END IF;
  RETURN NEW;
END; $$;
REVOKE EXECUTE ON FUNCTION public.notify_order_status() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS orders_notify ON public.orders;
CREATE TRIGGER orders_notify
AFTER INSERT OR UPDATE OF status, delivery_partner_id ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.notify_order_status();

-- === Email notification preference (transactional emails task) ===
ALTER TABLE public.profiles ADD COLUMN email_notifications boolean NOT NULL DEFAULT true;

-- === Customer <-> shop order chat ===
CREATE TABLE public.order_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_order_messages_order ON public.order_messages(order_id, created_at);
GRANT SELECT, INSERT ON public.order_messages TO authenticated;
GRANT ALL ON public.order_messages TO service_role;
ALTER TABLE public.order_messages ENABLE ROW LEVEL SECURITY;
-- Only the order's customer and the owning shop may read/send; no edit/delete
CREATE POLICY order_messages_select ON public.order_messages FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.orders o
    WHERE o.id = order_id
      AND (o.customer_id = auth.uid() OR public.owns_vendor(o.vendor_id))
  ));
CREATE POLICY order_messages_insert ON public.order_messages FOR INSERT TO authenticated
  WITH CHECK (
    sender_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id
        AND (o.customer_id = auth.uid() OR public.owns_vendor(o.vendor_id))
        AND o.status NOT IN ('CANCELLED','REJECTED')
    )
  );

-- Realtime for chat + notifications
ALTER TABLE public.order_messages REPLICA IDENTITY FULL;
ALTER TABLE public.notifications REPLICA IDENTITY FULL;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'order_messages') THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.order_messages';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'notifications') THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications';
  END IF;
END $$;

-- === Transactional email outbox (server-side sending, dedupe, logging) ===
CREATE TABLE public.email_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid REFERENCES public.orders(id) ON DELETE CASCADE,
  recipient_id uuid,
  event_key text NOT NULL,
  to_email text NOT NULL,
  subject text NOT NULL,
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','SENT','FAILED','SKIPPED')),
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,
  UNIQUE (order_id, event_key)
);
GRANT ALL ON public.email_events TO service_role;
ALTER TABLE public.email_events ENABLE ROW LEVEL SECURITY;

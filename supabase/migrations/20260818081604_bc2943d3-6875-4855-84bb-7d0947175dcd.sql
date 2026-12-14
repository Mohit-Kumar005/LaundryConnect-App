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
  ('Express Laundry','Priority same-day handling',6);
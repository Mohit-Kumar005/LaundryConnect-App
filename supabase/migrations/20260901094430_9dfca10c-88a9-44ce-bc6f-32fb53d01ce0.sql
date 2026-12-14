CREATE TABLE public.reviews (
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
FOR EACH ROW EXECUTE FUNCTION public.sync_vendor_rating();
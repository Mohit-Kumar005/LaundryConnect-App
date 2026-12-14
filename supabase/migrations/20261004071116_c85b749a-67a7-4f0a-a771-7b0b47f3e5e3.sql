CREATE POLICY "Shops and couriers see their customers" ON public.profiles FOR SELECT TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.orders o
  WHERE o.customer_id = profiles.id
    AND (public.owns_vendor(o.vendor_id) OR o.delivery_partner_id = auth.uid())
));
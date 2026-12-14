-- Delivery partners may browse unclaimed jobs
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
);
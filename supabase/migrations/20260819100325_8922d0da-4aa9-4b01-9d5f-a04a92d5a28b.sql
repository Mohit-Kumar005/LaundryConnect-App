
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

ALTER TABLE public.orders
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
FOR EACH ROW EXECUTE FUNCTION public.guard_order_cancellation();
CREATE OR REPLACE FUNCTION public.notify_order_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_owner uuid;
  v_label text;
BEGIN
  SELECT owner_id INTO v_owner FROM public.vendors WHERE id = NEW.vendor_id;
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.notifications (user_id, order_id, title, body)
    VALUES (NEW.customer_id, NEW.id, 'Order ' || NEW.order_number || ' placed', 'Your order has been sent to the shop.');
    IF v_owner IS NOT NULL THEN
      INSERT INTO public.notifications (user_id, order_id, title, body)
      VALUES (v_owner, NEW.id, 'New order ' || NEW.order_number, 'A customer placed a new order.');
    END IF;
  ELSIF TG_OP = 'UPDATE' AND NEW.status IS DISTINCT FROM OLD.status THEN
    v_label := replace(lower(NEW.status::text), '_', ' ');
    INSERT INTO public.notifications (user_id, order_id, title, body)
    VALUES (NEW.customer_id, NEW.id, 'Order ' || NEW.order_number || ' ' || v_label, 'Your order status changed to ' || v_label || '.');
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.notify_order_event() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER orders_notify_event
AFTER INSERT OR UPDATE OF status ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.notify_order_event();
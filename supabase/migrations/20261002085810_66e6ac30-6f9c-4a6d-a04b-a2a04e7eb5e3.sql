ALTER TABLE public.reviews ADD COLUMN vendor_reply text, ADD COLUMN replied_at timestamptz;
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
CREATE TRIGGER reviews_guard_update BEFORE UPDATE ON public.reviews FOR EACH ROW EXECUTE FUNCTION public.guard_review_update();
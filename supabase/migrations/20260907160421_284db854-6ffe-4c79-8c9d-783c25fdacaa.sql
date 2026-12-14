REVOKE EXECUTE ON FUNCTION public.guard_order_cancellation() FROM anon, authenticated, public;
REVOKE EXECUTE ON FUNCTION public.notify_order_status() FROM anon, authenticated, public;
REVOKE EXECUTE ON FUNCTION public.log_order_status() FROM anon, authenticated, public;
REVOKE EXECUTE ON FUNCTION public.sync_vendor_rating() FROM anon, authenticated, public;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM anon, authenticated, public;
REVOKE EXECUTE ON FUNCTION public.update_updated_at_column() FROM anon, authenticated, public;
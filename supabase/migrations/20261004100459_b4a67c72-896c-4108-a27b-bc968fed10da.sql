ALTER TABLE public.addresses
  ADD CONSTRAINT addresses_pincode_format CHECK (pincode ~ '^[1-9][0-9]{5}$') NOT VALID,
  ADD CONSTRAINT addresses_lengths CHECK (char_length(line1) BETWEEN 3 AND 200 AND char_length(city) BETWEEN 2 AND 60 AND char_length(label) <= 30 AND coalesce(char_length(line2),0) <= 200 AND coalesce(char_length(state),0) <= 60) NOT VALID;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_phone_format CHECK (phone IS NULL OR phone ~ '^[0-9+\- ]{7,15}$') NOT VALID,
  ADD CONSTRAINT profiles_name_length CHECK (char_length(full_name) <= 100) NOT VALID;
ALTER TABLE public.vendors
  ADD CONSTRAINT vendors_sane_values CHECK (char_length(business_name) BETWEEN 2 AND 100 AND pickup_fee >= 0 AND delivery_fee >= 0 AND express_fee >= 0 AND min_order_amount >= 0 AND max_orders_per_day >= 1 AND max_orders_per_slot >= 1 AND avg_turnaround_hours BETWEEN 1 AND 240) NOT VALID;
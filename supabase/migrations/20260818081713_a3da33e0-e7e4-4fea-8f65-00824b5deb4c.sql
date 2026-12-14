INSERT INTO public.vendors (business_name, slug, description, phone, city, area, address_line, latitude, longitude, status, rating, rating_count, completed_orders, min_order_amount, max_orders_per_day, max_orders_per_slot, avg_turnaround_hours, pickup_fee, delivery_fee, express_fee, opens_at, closes_at) VALUES
('SparkleWash Laundry','sparklewash','Premium wash & fold with eco-friendly detergents. Trusted by 2000+ households.','9876543210','Bengaluru','Koramangala','12, 5th Block, Koramangala',12.9352,77.6245,'APPROVED',4.8,214,1320,149,30,6,24,20,25,60,'08:00','21:00'),
('FreshFold Laundry Co.','freshfold','Affordable everyday laundry with same-day ironing service.','9876543211','Bengaluru','Indiranagar','44, 100 Feet Road, Indiranagar',12.9719,77.6412,'APPROVED',4.5,168,940,99,25,5,36,0,20,50,'07:30','20:30'),
('Royal Dry Cleaners','royal-dry-cleaners','Specialists in dry cleaning sarees, suits and delicate fabrics.','9876543212','Bengaluru','Jayanagar','8, 4th Block, Jayanagar',12.9250,77.5938,'APPROVED',4.7,301,2110,199,20,4,48,30,30,80,'09:00','20:00'),
('QuickClean Express','quickclean-express','Express laundry in under 12 hours. Perfect for busy professionals.','9876543213','Bengaluru','HSR Layout','21, Sector 2, HSR Layout',12.9121,77.6446,'APPROVED',4.3,89,410,79,40,8,12,15,15,40,'06:00','22:00');

WITH base(item, washing, ironing, combo, dry, folding, express) AS (
  VALUES ('Shirt',20,10,28,60,8,45),
         ('T-Shirt',18,9,25,55,8,40),
         ('Pant',30,15,40,80,10,60),
         ('Jeans',35,18,48,90,10,70),
         ('Kurta',25,12,34,70,9,55),
         ('Saree',60,30,80,150,15,110),
         ('Bedsheet',50,25,68,120,15,95),
         ('Blanket',90,40,120,200,20,160),
         ('Jacket',70,35,95,180,18,140),
         ('Suit',110,50,150,250,25,200),
         ('Other',40,20,55,100,12,80)
), mult(slug, m, hours) AS (
  VALUES ('sparklewash',1.10,24),('freshfold',0.90,36),('royal-dry-cleaners',1.25,48),('quickclean-express',1.00,12)
)
INSERT INTO public.vendor_prices (vendor_id, clothing_item_id, service_id, price, processing_hours)
SELECT v.id, ci.id, s.id,
  ROUND((CASE s.name
    WHEN 'Washing' THEN b.washing
    WHEN 'Ironing' THEN b.ironing
    WHEN 'Washing + Ironing' THEN b.combo
    WHEN 'Dry Cleaning' THEN b.dry
    WHEN 'Folding' THEN b.folding
    ELSE b.express END) * mult.m),
  CASE WHEN s.name = 'Express Laundry' THEN GREATEST(6, mult.hours / 2) ELSE mult.hours END
FROM base b
JOIN public.clothing_items ci ON ci.name = b.item
CROSS JOIN public.services s
JOIN mult ON true
JOIN public.vendors v ON v.slug = mult.slug;
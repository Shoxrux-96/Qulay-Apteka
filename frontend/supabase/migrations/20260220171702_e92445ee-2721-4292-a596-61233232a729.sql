
-- Marketplace products table (factory medicines for sale)
CREATE TABLE public.marketplace_products (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  generic_name TEXT DEFAULT '',
  manufacturer TEXT DEFAULT '',
  category TEXT DEFAULT '',
  description TEXT DEFAULT '',
  price NUMERIC NOT NULL DEFAULT 0,
  min_order_quantity INTEGER NOT NULL DEFAULT 1,
  stock_available INTEGER NOT NULL DEFAULT 0,
  unit TEXT NOT NULL DEFAULT 'dona',
  image_url TEXT DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.marketplace_products ENABLE ROW LEVEL SECURITY;

-- Everyone authenticated can view active products
CREATE POLICY "Anyone can view marketplace products"
ON public.marketplace_products FOR SELECT
USING (true);

-- Only owner can manage products
CREATE POLICY "Owner manages marketplace products"
ON public.marketplace_products FOR ALL
USING (has_role(auth.uid(), 'owner'::app_role));

-- Orders table
CREATE TABLE public.orders (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  order_number TEXT NOT NULL,
  pharmacy_id UUID REFERENCES public.pharmacies(id),
  user_id UUID NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  total_amount NUMERIC NOT NULL DEFAULT 0,
  notes TEXT DEFAULT '',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own pharmacy orders"
ON public.orders FOR SELECT
USING (
  pharmacy_id = (SELECT p.pharmacy_id FROM profiles p WHERE p.user_id = auth.uid() LIMIT 1)
  OR has_role(auth.uid(), 'owner'::app_role)
);

CREATE POLICY "Authenticated users can create orders"
ON public.orders FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Owner manages all orders"
ON public.orders FOR ALL
USING (has_role(auth.uid(), 'owner'::app_role));

-- Order items table
CREATE TABLE public.order_items (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.marketplace_products(id),
  quantity INTEGER NOT NULL DEFAULT 1,
  unit_price NUMERIC NOT NULL DEFAULT 0,
  total_price NUMERIC NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own order items"
ON public.order_items FOR SELECT
USING (
  order_id IN (
    SELECT o.id FROM orders o
    WHERE o.pharmacy_id = (SELECT p.pharmacy_id FROM profiles p WHERE p.user_id = auth.uid() LIMIT 1)
    OR has_role(auth.uid(), 'owner'::app_role)
  )
);

CREATE POLICY "Authenticated users can create order items"
ON public.order_items FOR INSERT
WITH CHECK (
  order_id IN (SELECT o.id FROM orders o WHERE o.user_id = auth.uid())
);

CREATE POLICY "Owner manages all order items"
ON public.order_items FOR ALL
USING (has_role(auth.uid(), 'owner'::app_role));

-- Auto generate order number
CREATE OR REPLACE FUNCTION public.generate_order_number()
RETURNS TRIGGER AS $$
BEGIN
  NEW.order_number := 'ORD-' || TO_CHAR(now(), 'YYYYMMDD') || '-' || LPAD(FLOOR(RANDOM() * 10000)::TEXT, 4, '0');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

CREATE TRIGGER set_order_number
BEFORE INSERT ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.generate_order_number();

-- Updated at triggers
CREATE TRIGGER update_marketplace_products_updated_at
BEFORE UPDATE ON public.marketplace_products
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_orders_updated_at
BEFORE UPDATE ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

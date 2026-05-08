
-- Factory inventory logs table
CREATE TABLE public.factory_inventory_logs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  product_id UUID NOT NULL REFERENCES public.marketplace_products(id) ON DELETE CASCADE,
  factory_id UUID NOT NULL REFERENCES public.factories(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  change_type TEXT NOT NULL,
  quantity INTEGER NOT NULL,
  previous_stock INTEGER NOT NULL DEFAULT 0,
  new_stock INTEGER NOT NULL DEFAULT 0,
  reason TEXT DEFAULT '',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.factory_inventory_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "factory_owner_view_own_logs"
ON public.factory_inventory_logs
FOR SELECT TO authenticated
USING (
  (factory_id = (SELECT p.factory_id FROM profiles p WHERE p.user_id = auth.uid() LIMIT 1)
   AND has_role(auth.uid(), 'factory_owner'::app_role))
);

CREATE POLICY "factory_owner_insert_own_logs"
ON public.factory_inventory_logs
FOR INSERT TO authenticated
WITH CHECK (
  (factory_id = (SELECT p.factory_id FROM profiles p WHERE p.user_id = auth.uid() LIMIT 1)
   AND has_role(auth.uid(), 'factory_owner'::app_role))
);

CREATE POLICY "owner_manage_factory_logs"
ON public.factory_inventory_logs
FOR ALL TO authenticated
USING (has_role(auth.uid(), 'owner'::app_role));

-- Trigger: auto decrease stock when tender bid is accepted
CREATE OR REPLACE FUNCTION public.handle_tender_bid_accepted()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_product_id UUID;
  v_factory_id UUID;
  v_prev_stock INTEGER;
BEGIN
  -- Only fire when status changes to 'accepted'
  IF NEW.status = 'accepted' AND (OLD.status IS DISTINCT FROM 'accepted') THEN
    -- Get product_id and factory_id from the tender
    SELECT t.product_id, t.factory_id INTO v_product_id, v_factory_id
    FROM tenders t WHERE t.id = NEW.tender_id;

    IF v_product_id IS NOT NULL THEN
      -- Get current stock
      SELECT stock_available INTO v_prev_stock
      FROM marketplace_products WHERE id = v_product_id;

      -- Decrease stock
      UPDATE marketplace_products
      SET stock_available = GREATEST(0, stock_available - NEW.quantity)
      WHERE id = v_product_id;

      -- Log the change
      INSERT INTO factory_inventory_logs (product_id, factory_id, user_id, change_type, quantity, previous_stock, new_stock, reason)
      VALUES (
        v_product_id,
        v_factory_id,
        NEW.user_id,
        'out',
        NEW.quantity,
        COALESCE(v_prev_stock, 0),
        GREATEST(0, COALESCE(v_prev_stock, 0) - NEW.quantity),
        'Tender taklifi qabul qilindi: ' || NEW.tender_id::text
      );
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_tender_bid_accepted
AFTER UPDATE ON public.tender_bids
FOR EACH ROW
EXECUTE FUNCTION public.handle_tender_bid_accepted();

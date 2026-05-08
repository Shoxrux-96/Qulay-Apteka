
-- Add factory_id to marketplace_products
ALTER TABLE public.marketplace_products ADD COLUMN IF NOT EXISTS factory_id uuid REFERENCES public.factories(id) ON DELETE SET NULL;

-- Add factory_id to profiles
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS factory_id uuid REFERENCES public.factories(id) ON DELETE SET NULL;

-- Create tenders table
CREATE TABLE public.tenders (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  factory_id uuid NOT NULL REFERENCES public.factories(id) ON DELETE CASCADE,
  created_by uuid NOT NULL,
  title text NOT NULL,
  description text DEFAULT '',
  product_id uuid REFERENCES public.marketplace_products(id) ON DELETE SET NULL,
  min_quantity integer NOT NULL DEFAULT 1,
  start_price numeric NOT NULL DEFAULT 0,
  start_date date NOT NULL DEFAULT CURRENT_DATE,
  end_date date NOT NULL,
  status text NOT NULL DEFAULT 'active',
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.tenders ENABLE ROW LEVEL SECURITY;

-- Create tender_bids table
CREATE TABLE public.tender_bids (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  tender_id uuid NOT NULL REFERENCES public.tenders(id) ON DELETE CASCADE,
  pharmacy_id uuid NOT NULL REFERENCES public.pharmacies(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  quantity integer NOT NULL DEFAULT 1,
  price numeric NOT NULL DEFAULT 0,
  total_amount numeric NOT NULL DEFAULT 0,
  notes text DEFAULT '',
  status text NOT NULL DEFAULT 'pending',
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.tender_bids ENABLE ROW LEVEL SECURITY;

-- RLS for marketplace_products: factory_owner can manage their own factory's products
CREATE POLICY "factory_owner_manage_own_products"
ON public.marketplace_products
FOR ALL
TO authenticated
USING (
  factory_id = (SELECT p.factory_id FROM profiles p WHERE p.user_id = auth.uid() LIMIT 1)
  AND has_role(auth.uid(), 'factory_owner'::app_role)
);

-- RLS for tenders
CREATE POLICY "factory_owner_manage_tenders"
ON public.tenders
FOR ALL
TO authenticated
USING (
  factory_id = (SELECT p.factory_id FROM profiles p WHERE p.user_id = auth.uid() LIMIT 1)
  AND has_role(auth.uid(), 'factory_owner'::app_role)
);

CREATE POLICY "authenticated_view_active_tenders"
ON public.tenders
FOR SELECT
TO authenticated
USING (status = 'active' OR has_role(auth.uid(), 'owner'::app_role));

CREATE POLICY "owner_manage_tenders"
ON public.tenders
FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'owner'::app_role));

-- RLS for tender_bids
CREATE POLICY "factory_owner_view_bids"
ON public.tender_bids
FOR SELECT
TO authenticated
USING (
  tender_id IN (SELECT t.id FROM tenders t WHERE t.factory_id = (SELECT p.factory_id FROM profiles p WHERE p.user_id = auth.uid() LIMIT 1))
  AND has_role(auth.uid(), 'factory_owner'::app_role)
);

CREATE POLICY "factory_owner_update_bids"
ON public.tender_bids
FOR UPDATE
TO authenticated
USING (
  tender_id IN (SELECT t.id FROM tenders t WHERE t.factory_id = (SELECT p.factory_id FROM profiles p WHERE p.user_id = auth.uid() LIMIT 1))
  AND has_role(auth.uid(), 'factory_owner'::app_role)
);

CREATE POLICY "pharmacy_users_create_bids"
ON public.tender_bids
FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = user_id
  AND (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'pharmacist'::app_role))
);

CREATE POLICY "pharmacy_users_view_own_bids"
ON public.tender_bids
FOR SELECT
TO authenticated
USING (
  pharmacy_id = (SELECT p.pharmacy_id FROM profiles p WHERE p.user_id = auth.uid() LIMIT 1)
);

CREATE POLICY "owner_manage_bids"
ON public.tender_bids
FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'owner'::app_role));

-- Triggers for updated_at
CREATE TRIGGER update_tenders_updated_at
BEFORE UPDATE ON public.tenders
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_tender_bids_updated_at
BEFORE UPDATE ON public.tender_bids
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Enable realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.tenders;
ALTER PUBLICATION supabase_realtime ADD TABLE public.tender_bids;

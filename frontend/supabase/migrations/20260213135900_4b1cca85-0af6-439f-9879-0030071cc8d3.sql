
-- Create debts table for pharmacy debt ledger
CREATE TABLE public.debts (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  pharmacy_id UUID NOT NULL REFERENCES public.pharmacies(id) ON DELETE CASCADE,
  customer_name TEXT NOT NULL,
  customer_phone TEXT DEFAULT '',
  amount NUMERIC NOT NULL DEFAULT 0,
  paid_amount NUMERIC NOT NULL DEFAULT 0,
  description TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'unpaid',
  due_date DATE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.debts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own pharmacy debts"
  ON public.debts FOR SELECT
  USING (
    pharmacy_id = (SELECT p.pharmacy_id FROM profiles p WHERE p.user_id = auth.uid() LIMIT 1)
    OR has_role(auth.uid(), 'owner'::app_role)
  );

CREATE POLICY "Staff can create debts"
  ON public.debts FOR INSERT
  WITH CHECK (
    has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'pharmacist'::app_role)
  );

CREATE POLICY "Staff can update debts"
  ON public.debts FOR UPDATE
  USING (
    has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'pharmacist'::app_role)
  );

CREATE POLICY "Admins can delete debts"
  ON public.debts FOR DELETE
  USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Owner manage debts"
  ON public.debts FOR ALL
  USING (has_role(auth.uid(), 'owner'::app_role));

CREATE TRIGGER update_debts_updated_at
  BEFORE UPDATE ON public.debts
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

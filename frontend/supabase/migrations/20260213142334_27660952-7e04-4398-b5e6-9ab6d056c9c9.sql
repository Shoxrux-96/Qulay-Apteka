
-- Add unique payment code to pharmacies
ALTER TABLE public.pharmacies ADD COLUMN IF NOT EXISTS payment_code TEXT UNIQUE;

-- Create a function to generate payment code on pharmacy insert
CREATE OR REPLACE FUNCTION public.generate_payment_code()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  NEW.payment_code := 'QA-' || LPAD(FLOOR(RANDOM() * 1000000)::TEXT, 6, '0');
  RETURN NEW;
END;
$$;

-- Create trigger
CREATE TRIGGER set_pharmacy_payment_code
BEFORE INSERT ON public.pharmacies
FOR EACH ROW
WHEN (NEW.payment_code IS NULL)
EXECUTE FUNCTION public.generate_payment_code();

-- Generate payment codes for existing pharmacies
UPDATE public.pharmacies 
SET payment_code = 'QA-' || LPAD(FLOOR(RANDOM() * 1000000)::TEXT, 6, '0')
WHERE payment_code IS NULL;


-- Add latitude and longitude to pharmacies
ALTER TABLE public.pharmacies ADD COLUMN IF NOT EXISTS latitude double precision;
ALTER TABLE public.pharmacies ADD COLUMN IF NOT EXISTS longitude double precision;

-- Add latitude and longitude to branches
ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS latitude double precision;
ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS longitude double precision;


-- Create factories/distributors table
CREATE TABLE public.factories (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  inn TEXT DEFAULT '',
  license TEXT DEFAULT '',
  country TEXT DEFAULT '',
  manufacturer_mark TEXT DEFAULT '',
  director_name TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  address TEXT DEFAULT '',
  region_id UUID REFERENCES public.regions(id),
  district_id UUID REFERENCES public.districts(id),
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  type TEXT NOT NULL DEFAULT 'factory', -- 'factory' or 'distributor'
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.factories ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view factories" ON public.factories FOR SELECT USING (true);
CREATE POLICY "Owner manages factories" ON public.factories FOR ALL USING (has_role(auth.uid(), 'owner'::app_role));

CREATE TRIGGER update_factories_updated_at BEFORE UPDATE ON public.factories
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

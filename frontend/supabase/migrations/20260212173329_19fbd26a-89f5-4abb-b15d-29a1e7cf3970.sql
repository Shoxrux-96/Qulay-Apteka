
-- Add storage temperature column to medicines
ALTER TABLE public.medicines ADD COLUMN storage_temperature text DEFAULT '' ;

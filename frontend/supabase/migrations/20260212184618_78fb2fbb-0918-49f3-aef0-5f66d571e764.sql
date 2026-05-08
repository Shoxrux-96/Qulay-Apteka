
-- 1. Add email column to profiles
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS email text DEFAULT '';

-- 2. Fix overly permissive SELECT policies on medicines
DROP POLICY IF EXISTS "Authenticated users can view medicines" ON public.medicines;
CREATE POLICY "Users view own pharmacy medicines" ON public.medicines
  FOR SELECT USING (
    pharmacy_id IS NULL OR
    pharmacy_id = (SELECT p.pharmacy_id FROM profiles p WHERE p.user_id = auth.uid() LIMIT 1)
    OR has_role(auth.uid(), 'owner'::app_role)
  );

-- 3. Fix overly permissive SELECT policies on sales
DROP POLICY IF EXISTS "Authenticated users can view sales" ON public.sales;
CREATE POLICY "Users view own pharmacy sales" ON public.sales
  FOR SELECT USING (
    pharmacy_id IS NULL OR
    pharmacy_id = (SELECT p.pharmacy_id FROM profiles p WHERE p.user_id = auth.uid() LIMIT 1)
    OR has_role(auth.uid(), 'owner'::app_role)
  );

-- 4. Fix overly permissive SELECT policies on sale_items
DROP POLICY IF EXISTS "Authenticated users can view sale items" ON public.sale_items;
CREATE POLICY "Users view own pharmacy sale_items" ON public.sale_items
  FOR SELECT USING (
    sale_id IN (
      SELECT id FROM sales WHERE pharmacy_id IS NULL OR
      pharmacy_id = (SELECT p.pharmacy_id FROM profiles p WHERE p.user_id = auth.uid() LIMIT 1)
    )
    OR has_role(auth.uid(), 'owner'::app_role)
  );

-- 5. Fix overly permissive SELECT policies on inventory_logs
DROP POLICY IF EXISTS "Authenticated users can view inventory logs" ON public.inventory_logs;
CREATE POLICY "Users view own pharmacy inventory" ON public.inventory_logs
  FOR SELECT USING (
    medicine_id IN (
      SELECT id FROM medicines WHERE pharmacy_id IS NULL OR
      pharmacy_id = (SELECT p.pharmacy_id FROM profiles p WHERE p.user_id = auth.uid() LIMIT 1)
    )
    OR has_role(auth.uid(), 'owner'::app_role)
  );

-- 6. Add DELETE policy for profiles (owner only)
CREATE POLICY "owner_delete_profiles" ON public.profiles
  FOR DELETE USING (has_role(auth.uid(), 'owner'::app_role));

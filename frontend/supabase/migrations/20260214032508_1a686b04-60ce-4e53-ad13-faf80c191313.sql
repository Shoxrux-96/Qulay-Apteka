
DROP POLICY IF EXISTS "Admins can delete debts" ON public.debts;
CREATE POLICY "Staff can delete debts"
ON public.debts
FOR DELETE
USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'pharmacist'::app_role));

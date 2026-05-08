
-- Regions table
CREATE TABLE public.regions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE
);

-- Districts table
CREATE TABLE public.districts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  region_id uuid NOT NULL REFERENCES public.regions(id) ON DELETE CASCADE,
  name text NOT NULL
);

-- Tariff plans
CREATE TABLE public.tariff_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text DEFAULT '',
  price numeric NOT NULL DEFAULT 0,
  duration_days integer NOT NULL DEFAULT 30,
  max_branches integer NOT NULL DEFAULT 1,
  max_users integer NOT NULL DEFAULT 5,
  features jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Pharmacies
CREATE TABLE public.pharmacies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  inn text DEFAULT '',
  license text DEFAULT '',
  phone text DEFAULT '',
  director_name text DEFAULT '',
  director_phone text DEFAULT '',
  address text DEFAULT '',
  region_id uuid REFERENCES public.regions(id),
  district_id uuid REFERENCES public.districts(id),
  tariff_plan_id uuid REFERENCES public.tariff_plans(id),
  subscription_start date,
  subscription_end date,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Branches
CREATE TABLE public.branches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pharmacy_id uuid NOT NULL REFERENCES public.pharmacies(id) ON DELETE CASCADE,
  name text NOT NULL,
  address text DEFAULT '',
  phone text DEFAULT '',
  region_id uuid REFERENCES public.regions(id),
  district_id uuid REFERENCES public.districts(id),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Payments
CREATE TABLE public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pharmacy_id uuid NOT NULL REFERENCES public.pharmacies(id) ON DELETE CASCADE,
  amount numeric NOT NULL DEFAULT 0,
  payment_method text NOT NULL DEFAULT 'naqd',
  payment_provider text DEFAULT '',
  transaction_id text DEFAULT '',
  status text NOT NULL DEFAULT 'pending',
  period_start date,
  period_end date,
  notes text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Multi-tenancy columns
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS pharmacy_id uuid REFERENCES public.pharmacies(id);
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS branch_id uuid REFERENCES public.branches(id);
ALTER TABLE public.medicines ADD COLUMN IF NOT EXISTS pharmacy_id uuid REFERENCES public.pharmacies(id);
ALTER TABLE public.sales ADD COLUMN IF NOT EXISTS pharmacy_id uuid REFERENCES public.pharmacies(id);

-- Enable RLS
ALTER TABLE public.regions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.districts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tariff_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pharmacies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;

-- RLS: Regions & Districts
CREATE POLICY "select_regions" ON public.regions FOR SELECT TO authenticated USING (true);
CREATE POLICY "manage_regions" ON public.regions FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'owner'));
CREATE POLICY "select_districts" ON public.districts FOR SELECT TO authenticated USING (true);
CREATE POLICY "manage_districts" ON public.districts FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'owner'));

-- RLS: Tariff plans
CREATE POLICY "select_tariff_plans" ON public.tariff_plans FOR SELECT TO authenticated USING (true);
CREATE POLICY "manage_tariff_plans" ON public.tariff_plans FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'owner'));

-- RLS: Pharmacies
CREATE POLICY "owner_manage_pharmacies" ON public.pharmacies FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'owner'));
CREATE POLICY "users_view_own_pharmacy" ON public.pharmacies FOR SELECT TO authenticated USING (
  id = (SELECT p.pharmacy_id FROM public.profiles p WHERE p.user_id = auth.uid() LIMIT 1)
);

-- RLS: Branches
CREATE POLICY "owner_manage_branches" ON public.branches FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'owner'));
CREATE POLICY "users_view_own_branches" ON public.branches FOR SELECT TO authenticated USING (
  pharmacy_id = (SELECT p.pharmacy_id FROM public.profiles p WHERE p.user_id = auth.uid() LIMIT 1)
);

-- RLS: Payments
CREATE POLICY "owner_manage_payments" ON public.payments FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'owner'));
CREATE POLICY "users_view_own_payments" ON public.payments FOR SELECT TO authenticated USING (
  pharmacy_id = (SELECT p.pharmacy_id FROM public.profiles p WHERE p.user_id = auth.uid() LIMIT 1)
);

-- Update profiles policies for owner access
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
CREATE POLICY "view_profiles" ON public.profiles FOR SELECT TO authenticated USING (
  auth.uid() = user_id OR public.has_role(auth.uid(), 'owner')
);
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "update_profiles" ON public.profiles FOR UPDATE TO authenticated USING (
  auth.uid() = user_id OR public.has_role(auth.uid(), 'owner')
);
DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
CREATE POLICY "insert_profiles" ON public.profiles FOR INSERT TO authenticated WITH CHECK (
  auth.uid() = user_id OR public.has_role(auth.uid(), 'owner')
);

-- Owner access to existing tables
CREATE POLICY "owner_manage_roles" ON public.user_roles FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'owner'));
CREATE POLICY "owner_manage_medicines" ON public.medicines FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'owner'));
CREATE POLICY "owner_manage_sales" ON public.sales FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'owner'));
CREATE POLICY "owner_manage_sale_items" ON public.sale_items FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'owner'));
CREATE POLICY "owner_manage_inventory" ON public.inventory_logs FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'owner'));

-- Triggers
CREATE TRIGGER update_tariff_plans_updated_at BEFORE UPDATE ON public.tariff_plans
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_pharmacies_updated_at BEFORE UPDATE ON public.pharmacies
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_branches_updated_at BEFORE UPDATE ON public.branches
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Seed regions
INSERT INTO public.regions (name) VALUES
  ('Toshkent shahri'), ('Toshkent viloyati'), ('Andijon viloyati'), ('Buxoro viloyati'),
  ('Farg''ona viloyati'), ('Jizzax viloyati'), ('Xorazm viloyati'), ('Namangan viloyati'),
  ('Navoiy viloyati'), ('Qashqadaryo viloyati'), ('Qoraqalpog''iston Respublikasi'),
  ('Samarqand viloyati'), ('Sirdaryo viloyati'), ('Surxondaryo viloyati');

-- Seed Xorazm tumanlari
INSERT INTO public.districts (region_id, name)
SELECT r.id, d.name FROM public.regions r,
(VALUES ('Urganch shahri'), ('Urganch tumani'), ('Xiva tumani'), ('Bog''ot tumani'),
('Gurlan tumani'), ('Xonqa tumani'), ('Shovot tumani'), ('Hazorasp tumani'),
('Yangiariq tumani'), ('Yangibozor tumani'), ('Qo''shko''pir tumani'),
('Tuproqqal''a tumani')) AS d(name)
WHERE r.name = 'Xorazm viloyati';

-- Seed Toshkent shahri tumanlari
INSERT INTO public.districts (region_id, name)
SELECT r.id, d.name FROM public.regions r,
(VALUES ('Bektemir tumani'), ('Chilonzor tumani'), ('Mirobod tumani'), ('Mirzo Ulug''bek tumani'),
('Olmazor tumani'), ('Sergeli tumani'), ('Shayxontohur tumani'), ('Uchtepa tumani'),
('Yakkasaroy tumani'), ('Yashnobod tumani'), ('Yunusobod tumani')) AS d(name)
WHERE r.name = 'Toshkent shahri';

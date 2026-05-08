export type DashboardPanel = "owner" | "factory" | "pharmacy";

interface DashboardContext {
  role?: string | null;
  factoryId?: string | null;
  pharmacyId?: string | null;
}

const FACTORY_ROLES = ["factory_owner", "distributor"];

export const getDashboardPanel = ({ role, factoryId, pharmacyId }: DashboardContext): DashboardPanel => {
  if (role === "owner") return "owner";
  if (FACTORY_ROLES.includes(role ?? "") || Boolean(factoryId) && !pharmacyId) return "factory";
  return "pharmacy";
};

export const getDashboardPath = (context: DashboardContext): string => {
  const panel = getDashboardPanel(context);
  if (panel === "owner") return "/owner/dashboard";
  if (panel === "factory") return "/factory/dashboard";
  return "/dashboard";
};

import { Navigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { DashboardPanel, getDashboardPanel, getDashboardPath } from "@/lib/roleRouting";

interface Props {
  children: React.ReactNode;
  requiredRole?: string;
  requiredPanel?: DashboardPanel;
  allowedRoles?: string[];
}

const ProtectedRoute = ({ children, requiredRole, requiredPanel, allowedRoles }: Props) => {
  const { user, loading, role } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          <p className="text-sm text-muted-foreground">Yuklanmoqda...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  const roleForRouting = role ?? user.role ?? null;
  const ctx = { role: roleForRouting, factoryId: user.factory_id, pharmacyId: user.pharmacy_id };
  const panel = getDashboardPanel(ctx);
  const dashboardPath = getDashboardPath(ctx);

  if (requiredRole && role !== requiredRole) {
    return <Navigate to={dashboardPath} replace />;
  }

  if (requiredPanel && panel !== requiredPanel) {
    return <Navigate to={dashboardPath} replace />;
  }

  if (allowedRoles && (!role || !allowedRoles.includes(role))) {
    return <Navigate to={dashboardPath} replace />;
  }

  if (!requiredRole && !requiredPanel && panel !== "pharmacy") {
    return <Navigate to={dashboardPath} replace />;
  }

  return <>{children}</>;
};

export default ProtectedRoute;

import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { getDashboardPath } from "@/lib/roleRouting";

const Index = () => {
  const navigate = useNavigate();
  const { user, loading, role } = useAuth();

  useEffect(() => {
    if (!loading) {
      if (!user) {
        navigate("/landing", { replace: true });
      } else {
        navigate(getDashboardPath({ role: role ?? user.role, factoryId: user.factory_id, pharmacyId: user.pharmacy_id }), { replace: true });
      }
    }
  }, [user, loading, role, navigate]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
    </div>
  );
};

export default Index;

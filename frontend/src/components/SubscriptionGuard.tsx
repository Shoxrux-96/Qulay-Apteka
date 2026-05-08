import { useSubscription } from "@/hooks/useSubscription";
import { useAuth } from "@/hooks/useAuth";
import { Card, CardContent } from "@/components/ui/card";
import { AlertTriangle, Lock } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";

interface Props {
  children: React.ReactNode;
  featureName?: string;
}

const SubscriptionGuard = ({ children, featureName }: Props) => {
  const { role } = useAuth();
  const { isActive, daysLeft, loading, tariffName } = useSubscription();
  const navigate = useNavigate();

  // Owner and admin always have access
  if (role === "owner" || role === "admin") return <>{children}</>;
  
  if (loading) return null;

  // If subscription expired, block access
  if (!isActive && daysLeft !== null) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Card className="max-w-md w-full border-destructive">
          <CardContent className="pt-6 text-center space-y-4">
            <Lock className="w-12 h-12 text-destructive mx-auto" />
            <h2 className="text-xl font-bold text-destructive">Obuna muddati tugagan!</h2>
            <p className="text-muted-foreground">
              {featureName ? `"${featureName}" funksiyasidan foydalanish uchun` : "Tizimdan foydalanish uchun"} obuna muddatini uzaytiring.
            </p>
            {tariffName && (
              <p className="text-sm text-muted-foreground">Joriy tarif: <strong>{tariffName}</strong></p>
            )}
            <Button onClick={() => navigate("/subscription")} className="w-full">
              Obuna sahifasiga o'tish
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Show warning banner if less than 7 days
  if (daysLeft !== null && daysLeft <= 7 && daysLeft > 0) {
    return (
      <>
        <div className="mb-4 p-3 rounded-lg bg-orange-50 border border-orange-300 flex items-center gap-2 text-sm">
          <AlertTriangle className="w-4 h-4 text-orange-600 shrink-0" />
          <span className="text-orange-800">
            Obuna muddati tugashiga <strong>{daysLeft} kun</strong> qoldi. To'lovni o'z vaqtida amalga oshiring.
          </span>
        </div>
        {children}
      </>
    );
  }

  return <>{children}</>;
};

export default SubscriptionGuard;

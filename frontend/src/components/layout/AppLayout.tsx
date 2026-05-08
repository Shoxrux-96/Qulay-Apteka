import { Outlet, Link } from "react-router-dom";
import AppSidebar from "./AppSidebar";
import SubscriptionGuard from "@/components/SubscriptionGuard";
import { useIsMobile } from "@/hooks/use-mobile";
import { useAuth } from "@/hooks/useAuth";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { GitBranch } from "lucide-react";

const AppLayout = () => {
  const isMobile = useIsMobile();
  const { user } = useAuth();
  const [branchName, setBranchName] = useState<string | null>(null);
  const [pharmacyName, setPharmacyName] = useState<string | null>(null);

  const isBranchUser = !!user?.branch_id;

  useEffect(() => {
    if (user?.branch_id) {
      api.get<any>("/branches/my")
        .then((b) => setBranchName(b?.name ?? null))
        .catch(() => {});
    }
    if (user?.pharmacy_id) {
      api.get<any>(`/pharmacies/${user.pharmacy_id}`)
        .then((p) => setPharmacyName(p?.name ?? null))
        .catch(() => {});
    }
  }, [user?.branch_id, user?.pharmacy_id]);

  return (
    <div className="min-h-screen bg-background">
      <AppSidebar />

      {/* Filial top banner */}
      {isBranchUser && (
        <div
          className={`fixed top-0 right-0 z-30 flex items-center gap-2 px-4 py-2 text-xs font-medium bg-primary text-primary-foreground shadow-sm ${
            isMobile ? "left-0" : "left-[240px]"
          }`}
          style={{ height: 36 }}
        >
          <GitBranch className="w-3.5 h-3.5 flex-shrink-0" />
          <span className="opacity-70">Filial:</span>
          <span className="font-bold">{branchName ?? "…"}</span>
          {pharmacyName && (
            <>
              <span className="opacity-40 mx-1">|</span>
              <span className="opacity-70">Dorixona:</span>
              <span>{pharmacyName}</span>
            </>
          )}
          <Link
            to="/reports"
            className="ml-auto text-primary-foreground/80 hover:text-primary-foreground underline underline-offset-2 hidden sm:block"
          >
            Hisobot →
          </Link>
        </div>
      )}

      <main
        className={[
          isMobile ? "pt-14 p-4" : "ml-[240px] p-6 transition-all duration-300",
          isBranchUser ? (isMobile ? "pt-[88px]" : "pt-[52px]") : "",
        ].join(" ")}
      >
        <SubscriptionGuard>
          <Outlet />
        </SubscriptionGuard>
      </main>
    </div>
  );
};

export default AppLayout;

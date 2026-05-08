import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";

interface SubscriptionInfo {
  isActive: boolean;
  daysLeft: number | null;
  tariffName: string | null;
  maxBranches: number;
  maxUsers: number;
  features: string[];
  loading: boolean;
}

export const useSubscription = () => {
  const { user } = useAuth();
  const [info, setInfo] = useState<SubscriptionInfo>({
    isActive: false,
    daysLeft: null,
    tariffName: null,
    maxBranches: 0,
    maxUsers: 0,
    features: [],
    loading: true,
  });

  useEffect(() => {
    if (!user || !user.pharmacy_id) {
      setInfo((prev) => ({ ...prev, loading: false }));
      return;
    }

    const fetchSub = async () => {
      try {
        const pharm = await api.get<{
          id: string;
          subscription_end?: string;
          tariff_plan_id?: string;
        }>("/pharmacies/my");

        if (!pharm) {
          setInfo((prev) => ({ ...prev, loading: false }));
          return;
        }

        const daysLeft = pharm.subscription_end
          ? Math.ceil(
              (new Date(pharm.subscription_end).getTime() - Date.now()) /
                (1000 * 60 * 60 * 24)
            )
          : null;
        const isActive = daysLeft !== null && daysLeft > 0;

        let tariffName: string | null = null;
        let maxBranches = 0;
        let maxUsers = 0;
        let features: string[] = [];

        if (pharm.tariff_plan_id) {
          try {
            const tariff = await api.get<{
              name: string;
              max_branches: number;
              max_users: number;
              features?: string[];
            }>(`/tariffs/${pharm.tariff_plan_id}`);
            tariffName = tariff.name;
            maxBranches = tariff.max_branches ?? 0;
            maxUsers = tariff.max_users ?? 0;
            features = Array.isArray(tariff.features) ? tariff.features : [];
          } catch {
            // tariff not found
          }
        }

        setInfo({ isActive, daysLeft, tariffName, maxBranches, maxUsers, features, loading: false });
      } catch {
        setInfo((prev) => ({ ...prev, loading: false }));
      }
    };

    fetchSub();
  }, [user]);

  return info;
};

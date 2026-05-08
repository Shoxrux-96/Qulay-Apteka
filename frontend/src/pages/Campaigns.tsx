import { useState, useEffect } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { Megaphone, Gift, TrendingUp, Users, Calendar, CheckCircle } from "lucide-react";

const typeLabels: Record<string, string> = {
  cashback: "Cashback",
  bonus: "Bonus",
  shelf_promotion: "Shelf Promo",
  pharmacist_incentive: "Farmasevt bonus",
};

const typeColors: Record<string, string> = {
  cashback: "bg-green-100 text-green-700 border-green-200",
  bonus: "bg-blue-100 text-blue-700 border-blue-200",
  shelf_promotion: "bg-purple-100 text-purple-700 border-purple-200",
  pharmacist_incentive: "bg-orange-100 text-orange-700 border-orange-200",
};

const Campaigns = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState<string | null>(null);
  const [joined, setJoined] = useState<Set<string>>(new Set());

  useEffect(() => {
    api.get<any[]>("/campaigns?status=active&limit=100")
      .then(data => setCampaigns(data ?? []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const handleJoin = async (campaignId: string) => {
    setJoining(campaignId);
    try {
      await api.post(`/campaigns/${campaignId}/join`, { pharmacy_id: user?.pharmacy_id || null });
      toast({ title: "Kampaniyaga qo'shildingiz!" });
      setJoined(prev => new Set([...prev, campaignId]));
    } catch (e: any) {
      toast({ title: "Xatolik", description: e.message, variant: "destructive" });
    } finally {
      setJoining(null);
    }
  };

  const formatReward = (c: any) =>
    c.reward_type === "percent" ? `${c.reward_value}% cashback` : `${Number(c.reward_value).toLocaleString()} so'm bonus`;

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="page-title flex items-center gap-2"><Megaphone className="w-6 h-6" /> Marketing Kampaniyalar</h1>
        <p className="page-description">Ishlab chiqaruvchilarning promo kampaniyalariga qo'shiling va mukofot oling</p>
      </div>

      {loading ? (
        <div className="flex justify-center py-16"><div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" /></div>
      ) : campaigns.length === 0 ? (
        <div className="text-center py-16 text-muted-foreground">
          <Megaphone className="w-12 h-12 mx-auto mb-3 opacity-30" />
          <p>Faol kampaniyalar yo'q</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {campaigns.map(c => {
            const isJoined = joined.has(c.id);
            return (
              <Card key={c.id} className="hover:shadow-md transition-shadow flex flex-col overflow-hidden">
                <div className="h-1.5 w-full bg-gradient-to-r from-primary to-primary/50" />
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between gap-2">
                    <CardTitle className="text-base font-semibold leading-tight">{c.title}</CardTitle>
                    <span className={`text-xs px-2 py-0.5 rounded-full border font-medium shrink-0 ${typeColors[c.campaign_type] ?? "bg-gray-100 text-gray-700"}`}>
                      {typeLabels[c.campaign_type] ?? c.campaign_type}
                    </span>
                  </div>
                </CardHeader>
                <CardContent className="flex-1 space-y-3">
                  <div className="rounded-lg bg-primary/5 border border-primary/10 p-3 text-center">
                    <Gift className="w-5 h-5 text-primary mx-auto mb-1" />
                    <p className="font-bold text-primary text-lg">{formatReward(c)}</p>
                    {c.min_purchase_qty > 1 && <p className="text-xs text-muted-foreground">Min: {c.min_purchase_qty} dona sotilganda</p>}
                  </div>
                  {c.description && <p className="text-xs text-muted-foreground line-clamp-3">{c.description}</p>}
                  <div className="space-y-1.5 text-xs text-muted-foreground">
                    <div className="flex items-center gap-1.5"><Users className="w-3.5 h-3.5" />{c.participants_count} dorixona qo'shilgan</div>
                    <div className="flex items-center gap-1.5"><Calendar className="w-3.5 h-3.5" />
                      {new Date(c.start_date).toLocaleDateString("uz-UZ")} — {new Date(c.end_date).toLocaleDateString("uz-UZ")}
                    </div>
                  </div>
                  <Button className="w-full" variant={isJoined ? "secondary" : "default"}
                    disabled={isJoined || joining === c.id} onClick={() => handleJoin(c.id)}>
                    {isJoined ? <><CheckCircle className="w-4 h-4 mr-2" /> Qo'shildingiz</> : joining === c.id ? "..." : <><TrendingUp className="w-4 h-4 mr-2" /> Qo'shilish</>}
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default Campaigns;

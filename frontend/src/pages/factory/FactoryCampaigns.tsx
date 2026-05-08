import { useState, useEffect, useCallback } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { Megaphone, Plus, Users, Gift, Calendar, X } from "lucide-react";
import { format } from "date-fns";

const typeLabels: Record<string, string> = {
  cashback: "Cashback",
  bonus: "Bonus mahsulot",
  shelf_promotion: "Shelf Promotion",
  pharmacist_incentive: "Farmasevt incentive",
};

const FactoryCampaigns = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    title: "", description: "", campaign_type: "cashback",
    reward_value: "", reward_type: "percent", min_purchase_qty: "1",
    start_date: format(new Date(), "yyyy-MM-dd"), end_date: "",
  });

  const fetchCampaigns = useCallback(async () => {
    // Show ALL campaigns from all factories (visible to everyone)
    const data = await api.get<any[]>("/campaigns?status=active&limit=200").catch(() => []);
    setCampaigns(data ?? []);
    setLoading(false);
  }, []);

  useEffect(() => { if (user) fetchCampaigns(); }, [user?.id]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post("/campaigns", {
        ...form,
        reward_value: Number(form.reward_value),
        min_purchase_qty: Number(form.min_purchase_qty),
        factory_id: user?.factory_id,
        start_date: new Date(form.start_date).toISOString(),
        end_date: new Date(form.end_date).toISOString(),
      });
      toast({ title: "Kampaniya yaratildi" });
      setDialogOpen(false);
      fetchCampaigns();
    } catch (e: any) {
      toast({ title: "Xatolik", description: e.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const closeCampaign = async (id: string) => {
    try {
      await api.patch(`/campaigns/${id}`, { status: "closed" });
      toast({ title: "Kampaniya yopildi" });
      fetchCampaigns();
    } catch (e: any) {
      toast({ title: "Xatolik", description: e.message, variant: "destructive" });
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title flex items-center gap-2"><Megaphone className="w-6 h-6" /> Kampaniyalar</h1>
          <p className="page-description">Marketing kampaniyalar yarating va dorixonalarni jalb qiling</p>
        </div>
        <Button onClick={() => setDialogOpen(true)}><Plus className="w-4 h-4 mr-2" /> Kampaniya yaratish</Button>
      </div>

      {loading ? (
        <div className="flex justify-center py-16"><div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" /></div>
      ) : campaigns.length === 0 ? (
        <div className="text-center py-16 text-muted-foreground">
          <Megaphone className="w-12 h-12 mx-auto mb-3 opacity-30" />
          <p>Hali kampaniyalar yo'q</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {campaigns.map(c => {
            const isMine = c.factory_id && c.factory_id === user?.factory_id;
            return (
            <Card key={c.id} className="flex flex-col">
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-2">
                  <CardTitle className="text-base">{c.title}</CardTitle>
                  <div className="flex gap-1 shrink-0">
                    {isMine && <Badge variant="outline" className="text-xs text-blue-700 border-blue-300">Bizniki</Badge>}
                    <Badge variant={c.status === "active" ? "default" : "secondary"}>{c.status === "active" ? "Faol" : "Yopilgan"}</Badge>
                  </div>
                </div>
                <Badge variant="outline" className="w-fit text-xs">{typeLabels[c.campaign_type] ?? c.campaign_type}</Badge>
              </CardHeader>
              <CardContent className="flex-1 space-y-3">
                <div className="rounded-lg bg-primary/5 p-3 text-center">
                  <Gift className="w-4 h-4 text-primary mx-auto mb-1" />
                  <p className="font-bold text-primary">
                    {c.reward_type === "percent" ? `${c.reward_value}% cashback` : `${Number(c.reward_value).toLocaleString()} so'm`}
                  </p>
                </div>
                {c.description && <p className="text-xs text-muted-foreground line-clamp-2">{c.description}</p>}
                <div className="space-y-1 text-xs text-muted-foreground">
                  <div className="flex items-center gap-1.5"><Users className="w-3.5 h-3.5" />{c.participants_count} dorixona</div>
                  <div className="flex items-center gap-1.5"><Calendar className="w-3.5 h-3.5" />{new Date(c.end_date).toLocaleDateString("uz-UZ")} gacha</div>
                </div>
                {c.status === "active" && isMine && (
                  <Button variant="outline" size="sm" className="w-full" onClick={() => closeCampaign(c.id)}>
                    <X className="w-4 h-4 mr-2" /> Yopish
                  </Button>
                )}
              </CardContent>
            </Card>
          );})}

        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Yangi kampaniya</DialogTitle>
            <DialogDescription>Dorixonalar jalb qilish uchun marketing kampaniyasi yarating</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4">
            <div><Label>Sarlavha *</Label><Input value={form.title} onChange={e => setForm({...form, title: e.target.value})} required /></div>
            <div>
              <Label>Turi *</Label>
              <Select value={form.campaign_type} onValueChange={v => setForm({...form, campaign_type: v})}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(typeLabels).map(([k,v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Mukofot miqdori *</Label>
                <Input type="number" value={form.reward_value} onChange={e => setForm({...form, reward_value: e.target.value})} required />
              </div>
              <div>
                <Label>Turi</Label>
                <Select value={form.reward_type} onValueChange={v => setForm({...form, reward_type: v})}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="percent">Foiz (%)</SelectItem>
                    <SelectItem value="fixed">Belgilangan (so'm)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Min sotish (dona)</Label>
                <Input type="number" value={form.min_purchase_qty} onChange={e => setForm({...form, min_purchase_qty: e.target.value})} />
              </div>
              <div>
                <Label>Boshlanish *</Label>
                <Input type="date" value={form.start_date} onChange={e => setForm({...form, start_date: e.target.value})} required />
              </div>
              <div className="col-span-2">
                <Label>Tugash *</Label>
                <Input type="date" value={form.end_date} onChange={e => setForm({...form, end_date: e.target.value})} required />
              </div>
            </div>
            <div><Label>Tavsif</Label><Textarea value={form.description} onChange={e => setForm({...form, description: e.target.value})} rows={3} /></div>
            <Button type="submit" className="w-full" disabled={saving}>{saving ? "Yaratilmoqda..." : "Yaratish"}</Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default FactoryCampaigns;

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Plus, Pencil, Trash2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import TariffDialog from "@/components/owner/TariffDialog";

// ─── Main page ────────────────────────────────────────────────────────────────

const TariffPlans = () => {
  const [tariffs, setTariffs] = useState<any[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const { toast } = useToast();

  const fetchAll = async () => {
    try {
      const t = await api.get<any[]>("/tariffs/all");
      setTariffs(t ?? []);
    } catch (e: any) {
      toast({ title: "Xatolik", description: e.message, variant: "destructive" });
    }
  };

  useEffect(() => { fetchAll(); }, []);

  const handleDelete = async (id: string) => {
    try {
      await api.delete(`/tariffs/${id}`);
      toast({ title: "O'chirildi" });
      fetchAll();
    } catch (e: any) {
      toast({ title: "Xatolik", description: e.message, variant: "destructive" });
    }
  };

  return (
    <div className="space-y-8 animate-fade-in">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h1 className="page-title">Tarif rejalar</h1>
          <p className="page-description">Dorixonalar uchun tarif rejalarini boshqaring</p>
        </div>
        <Button onClick={() => { setEditing(null); setDialogOpen(true); }}>
          <Plus className="w-4 h-4 mr-2" /> Tarif qo'shish
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {tariffs.length === 0 ? (
          <p className="col-span-full text-center text-muted-foreground py-12">Tarif rejalar topilmadi</p>
        ) : tariffs.map((t) => (
          <Card key={t.id} className="relative">
            <CardHeader className="pb-3">
              <div className="flex items-start justify-between">
                <div>
                  <CardTitle className="text-lg">{t.name}</CardTitle>
                  <p className="text-sm text-muted-foreground mt-1">{t.description}</p>
                </div>
                <Badge variant={t.is_active ? "default" : "secondary"}>
                  {t.is_active ? "Faol" : "Nofaol"}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-2xl font-bold text-primary">
                {Number(t.price).toLocaleString()} <span className="text-sm font-normal text-muted-foreground">so'm/{t.duration_days} kun</span>
              </p>
              <div className="text-sm space-y-1 text-muted-foreground">
                <p>Filiallar: <span className="text-foreground font-medium">{t.max_branches}</span></p>
                <p>Foydalanuvchilar: <span className="text-foreground font-medium">{t.max_users}</span></p>
              </div>
              {Array.isArray(t.features) && t.features.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {(t.features as string[]).map((f, i) => (
                    <Badge key={i} variant="outline" className="text-xs">{f}</Badge>
                  ))}
                </div>
              )}
              <div className="flex gap-2 pt-2">
                <Button size="sm" variant="outline" onClick={() => { setEditing(t); setDialogOpen(true); }}>
                  <Pencil className="w-3 h-3 mr-1" /> Tahrirlash
                </Button>
                <Button size="sm" variant="outline" onClick={() => handleDelete(t.id)}>
                  <Trash2 className="w-3 h-3 mr-1 text-destructive" /> O'chirish
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <TariffDialog open={dialogOpen} onOpenChange={setDialogOpen} tariff={editing} onSuccess={fetchAll} />
    </div>
  );
};

export default TariffPlans;

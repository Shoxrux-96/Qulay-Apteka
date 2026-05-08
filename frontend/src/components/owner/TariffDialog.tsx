import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { X, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tariff: any;
  onSuccess: () => void;
}

const TariffDialog = ({ open, onOpenChange, tariff, onSuccess }: Props) => {
  const { toast } = useToast();
  const [form, setForm] = useState({
    name: "", description: "", price: 0, duration_days: 30,
    max_branches: 1, max_users: 5, is_active: true,
  });
  const [features, setFeatures] = useState<string[]>([]);
  const [newFeature, setNewFeature] = useState("");

  useEffect(() => {
    if (tariff) {
      setForm({
        name: tariff.name, description: tariff.description || "",
        price: tariff.price, duration_days: tariff.duration_days,
        max_branches: tariff.max_branches, max_users: tariff.max_users,
        is_active: tariff.is_active,
      });
      setFeatures(Array.isArray(tariff.features) ? tariff.features : []);
    } else {
      setForm({ name: "", description: "", price: 0, duration_days: 30, max_branches: 1, max_users: 5, is_active: true });
      setFeatures([]);
    }
  }, [tariff, open]);

  const addFeature = () => {
    if (newFeature.trim()) { setFeatures([...features, newFeature.trim()]); setNewFeature(""); }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const { is_active, ...rest } = form;
    const payload = { ...rest, features };
    try {
      if (tariff) await api.patch(`/tariffs/${tariff.id}`, { ...payload, is_active });
      else await api.post("/tariffs", payload);
      toast({ title: tariff ? "Yangilandi" : "Qo'shildi" });
      onOpenChange(false);
      onSuccess();
    } catch (e: any) {
      toast({ title: "Xatolik", description: e.message, variant: "destructive" });
    }
  };

  const update = (key: string, value: any) => setForm((f) => ({ ...f, [key]: value }));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{tariff ? "Tarifni tahrirlash" : "Yangi tarif reja"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label>Nomi *</Label>
            <Input value={form.name} onChange={(e) => update("name", e.target.value)} required />
          </div>
          <div className="space-y-2">
            <Label>Tavsif</Label>
            <Textarea value={form.description} onChange={(e) => update("description", e.target.value)} rows={2} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Narx (so'm)</Label>
              <Input type="number" value={form.price} onChange={(e) => update("price", +e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Muddat (kun)</Label>
              <Input type="number" value={form.duration_days} onChange={(e) => update("duration_days", +e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Max filiallar</Label>
              <Input type="number" value={form.max_branches} onChange={(e) => update("max_branches", +e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Max foydalanuvchilar</Label>
              <Input type="number" value={form.max_users} onChange={(e) => update("max_users", +e.target.value)} />
            </div>
          </div>
          <div className="space-y-2">
            <Label>Funksiyalar</Label>
            <div className="flex gap-2">
              <Input value={newFeature} onChange={(e) => setNewFeature(e.target.value)} placeholder="Funksiya nomi"
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addFeature(); } }} />
              <Button type="button" size="icon" variant="outline" onClick={addFeature}><Plus className="w-4 h-4" /></Button>
            </div>
            <div className="flex flex-wrap gap-1 mt-2">
              {features.map((f, i) => (
                <Badge key={i} variant="secondary" className="gap-1">
                  {f} <X className="w-3 h-3 cursor-pointer" onClick={() => setFeatures(features.filter((_, j) => j !== i))} />
                </Badge>
              ))}
            </div>
          </div>
          <Button type="submit" className="w-full">{tariff ? "Saqlash" : "Qo'shish"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default TariffDialog;

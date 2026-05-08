import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Plus, Pencil, Trash2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import PharmacyDialog from "@/components/owner/PharmacyDialog";

const PharmacyManagement = () => {
  const [pharmacies, setPharmacies] = useState<any[]>([]);
  const [tariffs, setTariffs] = useState<Record<string, string>>({});
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const { toast } = useToast();

  const fetchPharmacies = async () => {
    try {
      const data = await api.get<any[]>("/pharmacies?limit=500");
      setPharmacies(data ?? []);
    } catch (e: any) {
      toast({ title: "Xatolik", description: e.message, variant: "destructive" });
    }
  };

  useEffect(() => {
    fetchPharmacies();
    api.get<any[]>("/tariffs").then((data) => {
      const map: Record<string, string> = {};
      (data ?? []).forEach((t) => { map[t.id] = t.name; });
      setTariffs(map);
    }).catch(() => {});
  }, []);

  const handleDelete = async (id: string) => {
    if (!confirm("O'chirishni tasdiqlaysizmi?")) return;
    try {
      await api.delete(`/pharmacies/${id}`);
      toast({ title: "O'chirildi" });
      fetchPharmacies();
    } catch (e: any) {
      toast({ title: "Xatolik", description: e.message, variant: "destructive" });
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Dorixonalar</h1>
          <p className="page-description">Barcha dorixonalarni boshqaring</p>
        </div>
        <Button onClick={() => { setEditing(null); setDialogOpen(true); }}>
          <Plus className="w-4 h-4 mr-2" /> Dorixona qo'shish
        </Button>
      </div>

      <div className="rounded-xl border border-border bg-card overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nomi</TableHead>
              <TableHead>INN</TableHead>
              <TableHead>Direktor</TableHead>
              <TableHead>Telefon</TableHead>
              <TableHead>Viloyat</TableHead>
              <TableHead>Tuman</TableHead>
              <TableHead>Tarif</TableHead>
              <TableHead>Holati</TableHead>
              <TableHead className="w-[100px]">Amallar</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pharmacies.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="text-center py-8 text-muted-foreground">
                  Dorixonalar topilmadi
                </TableCell>
              </TableRow>
            ) : pharmacies.map((p) => (
              <TableRow key={p.id}>
                <TableCell className="font-medium">{p.name}</TableCell>
                <TableCell>{p.inn || "—"}</TableCell>
                <TableCell>{p.director_name || "—"}</TableCell>
                <TableCell>{p.phone || p.director_phone || "—"}</TableCell>
                <TableCell>{p.region_name || "—"}</TableCell>
                <TableCell>{p.district_name || "—"}</TableCell>
                <TableCell>{tariffs[p.tariff_plan_id] || "—"}</TableCell>
                <TableCell>
                  <Badge variant={p.is_active ? "default" : "secondary"}>
                    {p.is_active ? "Faol" : "Nofaol"}
                  </Badge>
                </TableCell>
                <TableCell>
                  <div className="flex gap-1">
                    <Button size="icon" variant="ghost" onClick={() => { setEditing(p); setDialogOpen(true); }}>
                      <Pencil className="w-4 h-4" />
                    </Button>
                    <Button size="icon" variant="ghost" onClick={() => handleDelete(p.id)}>
                      <Trash2 className="w-4 h-4 text-destructive" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <PharmacyDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        pharmacy={editing}
        onSuccess={fetchPharmacies}
      />
    </div>
  );
};

export default PharmacyManagement;

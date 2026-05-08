import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Plus, Pencil, Trash2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import FactoryDialog from "@/components/owner/FactoryDialog";

const FactoryManagement = () => {
  const [factories, setFactories] = useState<any[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const { toast } = useToast();

  const fetchFactories = async () => {
    try {
      const data = await api.get<any[]>("/factories?limit=200");
      setFactories(data ?? []);
    } catch (e: any) {
      toast({ title: "Xatolik", description: e.message, variant: "destructive" });
    }
  };

  useEffect(() => { fetchFactories(); }, []);

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`"${name}" ni o'chirishni tasdiqlaysizmi?`)) return;
    try {
      await api.delete(`/factories/${id}`);
      toast({ title: "O'chirildi" });
      fetchFactories();
    } catch (e: any) {
      toast({ title: "Xatolik", description: e.message, variant: "destructive" });
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Zavodlar va Distributorlar</h1>
          <p className="page-description">Barcha zavod va distributorlarni boshqaring</p>
        </div>
        <Button onClick={() => { setEditing(null); setDialogOpen(true); }}>
          <Plus className="w-4 h-4 mr-2" /> Zavod/Distributor qo'shish
        </Button>
      </div>

      <div className="rounded-xl border border-border bg-card overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nomi</TableHead>
              <TableHead>Turi</TableHead>
              <TableHead>INN</TableHead>
              <TableHead>Tarif reja</TableHead>
              <TableHead>Viloyat</TableHead>
              <TableHead>Tuman</TableHead>
              <TableHead>Davlat</TableHead>
              <TableHead>Direktor</TableHead>
              <TableHead>Telefon</TableHead>
              <TableHead>Holati</TableHead>
              <TableHead className="w-[100px]">Amallar</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {factories.length === 0 ? (
              <TableRow>
                <TableCell colSpan={11} className="text-center py-8 text-muted-foreground">
                  Hech narsa topilmadi
                </TableCell>
              </TableRow>
            ) : factories.map((f) => (
              <TableRow key={f.id}>
                <TableCell className="font-medium">{f.name}</TableCell>
                <TableCell>
                  <Badge variant={f.type === "factory" ? "default" : "outline"}>
                    {f.type === "factory" ? "Zavod" : "Distributor"}
                  </Badge>
                </TableCell>
                <TableCell>{f.inn || "—"}</TableCell>
                <TableCell>{f.tariff_name || "—"}</TableCell>
                <TableCell>{f.region_name || "—"}</TableCell>
                <TableCell>{f.district_name || "—"}</TableCell>
                <TableCell>{f.country || "—"}</TableCell>
                <TableCell>{f.director_name || "—"}</TableCell>
                <TableCell>{f.phone || "—"}</TableCell>
                <TableCell>
                  <Badge variant={f.is_active ? "default" : "secondary"}>
                    {f.is_active ? "Faol" : "Nofaol"}
                  </Badge>
                </TableCell>
                <TableCell>
                  <div className="flex gap-1">
                    <Button size="icon" variant="ghost" onClick={() => { setEditing(f); setDialogOpen(true); }}>
                      <Pencil className="w-4 h-4" />
                    </Button>
                    <Button size="icon" variant="ghost" onClick={() => handleDelete(f.id, f.name)}>
                      <Trash2 className="w-4 h-4 text-destructive" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <FactoryDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        factory={editing}
        onSuccess={fetchFactories}
      />
    </div>
  );
};

export default FactoryManagement;

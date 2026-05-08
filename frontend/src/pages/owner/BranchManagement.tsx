import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Plus, Pencil, Trash2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import BranchDialog from "@/components/owner/BranchDialog";

const BranchManagement = () => {
  const [branches, setBranches] = useState<any[]>([]);
  const [pharmacies, setPharmacies] = useState<Record<string, string>>({});
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const { toast } = useToast();

  const fetchBranches = async () => {
    try {
      const data = await api.get<any[]>("/branches?limit=500");
      setBranches(data ?? []);
    } catch (e: any) {
      toast({ title: "Xatolik", description: e.message, variant: "destructive" });
    }
  };

  useEffect(() => {
    fetchBranches();
    api.get<any[]>("/pharmacies?limit=500").then((data) => {
      const map: Record<string, string> = {};
      (data ?? []).forEach((p) => { map[p.id] = p.name; });
      setPharmacies(map);
    }).catch(() => {});
  }, []);

  const handleDelete = async (id: string) => {
    if (!confirm("O'chirishni tasdiqlaysizmi?")) return;
    try {
      await api.delete(`/branches/${id}`);
      toast({ title: "O'chirildi" });
      fetchBranches();
    } catch (e: any) {
      toast({ title: "Xatolik", description: e.message, variant: "destructive" });
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Filiallar</h1>
          <p className="page-description">Dorixona filiallarini boshqaring</p>
        </div>
        <Button onClick={() => { setEditing(null); setDialogOpen(true); }}>
          <Plus className="w-4 h-4 mr-2" /> Filial qo'shish
        </Button>
      </div>

      <div className="rounded-xl border border-border bg-card overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Filial nomi</TableHead>
              <TableHead>Dorixona</TableHead>
              <TableHead>Viloyat</TableHead>
              <TableHead>Tuman</TableHead>
              <TableHead>Telefon</TableHead>
              <TableHead>Holati</TableHead>
              <TableHead className="w-[100px]">Amallar</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {branches.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                  Filiallar topilmadi
                </TableCell>
              </TableRow>
            ) : branches.map((b) => (
              <TableRow key={b.id}>
                <TableCell className="font-medium">{b.name}</TableCell>
                <TableCell>{pharmacies[b.pharmacy_id] || "—"}</TableCell>
                <TableCell>{b.region_name || "—"}</TableCell>
                <TableCell>{b.district_name || "—"}</TableCell>
                <TableCell>{b.phone || "—"}</TableCell>
                <TableCell>
                  <Badge variant={b.is_active ? "default" : "secondary"}>
                    {b.is_active ? "Faol" : "Nofaol"}
                  </Badge>
                </TableCell>
                <TableCell>
                  <div className="flex gap-1">
                    <Button size="icon" variant="ghost" onClick={() => { setEditing(b); setDialogOpen(true); }}>
                      <Pencil className="w-4 h-4" />
                    </Button>
                    <Button size="icon" variant="ghost" onClick={() => handleDelete(b.id)}>
                      <Trash2 className="w-4 h-4 text-destructive" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <BranchDialog open={dialogOpen} onOpenChange={setDialogOpen} branch={editing} onSuccess={fetchBranches} />
    </div>
  );
};

export default BranchManagement;

import { useState, useEffect, useCallback } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Plus, Pencil, Trash2, Search } from "lucide-react";
import { fmtPrice } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";

const emptyForm = {
  name: "", inn: "", price: "", stock_available: "", min_order_quantity: "1",
  manufacturer: "", manufacturer_country: "", category: "", unit: "dona",
  description: "", batch_number: "", expire_date: "", storage_temperature: "",
};

const FactoryProducts = () => {
  const [products, setProducts] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const { toast } = useToast();
  const { user } = useAuth();

  const fetchProducts = useCallback(async () => {
    const fq = user?.factory_id ? `&factory_id=${user.factory_id}` : "";
    const data = await api.get<any[]>(`/marketplace/products?limit=500${fq}`).catch(() => null);
    setProducts(data ?? []);
  }, [user?.factory_id]);

  useEffect(() => {
    if (user) fetchProducts();
  }, [user?.id, fetchProducts]);

  const filtered = products.filter((p) =>
    p.name?.toLowerCase().includes(search.toLowerCase()) ||
    (p.inn || "").toLowerCase().includes(search.toLowerCase())
  );

  const openEdit = (p: any) => {
    setEditing(p);
    setForm({
      name: p.name, inn: p.inn || "", price: String(p.price), stock_available: String(p.stock_available),
      min_order_quantity: String(p.min_order_quantity || 1), manufacturer: p.manufacturer || "",
      manufacturer_country: p.manufacturer_country || "", category: p.category || "",
      unit: p.unit || "dona", description: p.description || "", batch_number: p.batch_number || "",
      expire_date: p.expire_date || "", storage_temperature: p.storage_temperature || "",
    });
    setDialogOpen(true);
  };

  const openNew = () => {
    setEditing(null);
    setForm(emptyForm);
    setDialogOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        price: Number(form.price),
        stock_available: Number(form.stock_available),
        min_order_quantity: Number(form.min_order_quantity),
        factory_id: user?.factory_id,
        is_active: true,
      };
      if (editing) {
        await api.patch(`/marketplace/products/${editing.id}`, payload);
        toast({ title: "Yangilandi" });
      } else {
        await api.post("/marketplace/products", payload);
        toast({ title: "Qo'shildi" });
      }
      setDialogOpen(false);
      fetchProducts();
    } catch (e: any) {
      toast({ title: "Xatolik", description: e.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.delete(`/marketplace/products/${id}`);
      toast({ title: "O'chirildi" });
      fetchProducts();
    } catch (e: any) {
      toast({ title: "Xatolik", description: e.message, variant: "destructive" });
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Mahsulotlar</h1>
          <p className="page-description">Zavod mahsulotlarini boshqaring</p>
        </div>
        <Button onClick={openNew}><Plus className="w-4 h-4 mr-2" /> Mahsulot qo'shish</Button>
      </div>

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input placeholder="Qidirish..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
      </div>

      <div className="rounded-xl border border-border bg-card overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nomi</TableHead>
              <TableHead>INN</TableHead>
              <TableHead>Narxi</TableHead>
              <TableHead>Zaxira</TableHead>
              <TableHead>Holati</TableHead>
              <TableHead className="w-[100px]">Amallar</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableRow><TableCell colSpan={6} className="text-center py-8 text-muted-foreground">Mahsulotlar topilmadi</TableCell></TableRow>
            ) : filtered.map((p) => (
              <TableRow key={p.id}>
                <TableCell className="font-medium">{p.name}</TableCell>
                <TableCell>{p.inn || "—"}</TableCell>
                <TableCell>{fmtPrice(Number(p.price))} so'm</TableCell>
                <TableCell>{p.stock_available}</TableCell>
                <TableCell><Badge variant={p.is_active ? "default" : "secondary"}>{p.is_active ? "Faol" : "Nofaol"}</Badge></TableCell>
                <TableCell>
                  <div className="flex gap-1">
                    <Button size="icon" variant="ghost" onClick={() => openEdit(p)}><Pencil className="w-4 h-4" /></Button>
                    <Button size="icon" variant="ghost" onClick={() => handleDelete(p.id)}><Trash2 className="w-4 h-4 text-destructive" /></Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{editing ? "Mahsulotni tahrirlash" : "Yangi mahsulot"}</DialogTitle></DialogHeader>
          <form onSubmit={handleSave} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2"><Label>Nomi *</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></div>
              <div><Label>INN</Label><Input value={form.inn} onChange={(e) => setForm({ ...form, inn: e.target.value })} /></div>
              <div><Label>Kategoriya</Label><Input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} /></div>
              <div><Label>Narxi *</Label><Input type="number" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} required /></div>
              <div><Label>Zaxira *</Label><Input type="number" value={form.stock_available} onChange={(e) => setForm({ ...form, stock_available: e.target.value })} required /></div>
              <div><Label>Min buyurtma</Label><Input type="number" value={form.min_order_quantity} onChange={(e) => setForm({ ...form, min_order_quantity: e.target.value })} /></div>
              <div><Label>Birlik</Label><Input value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} /></div>
              <div><Label>Partiya №</Label><Input value={form.batch_number} onChange={(e) => setForm({ ...form, batch_number: e.target.value })} /></div>
              <div><Label>Yaroqlilik</Label><Input type="date" value={form.expire_date} onChange={(e) => setForm({ ...form, expire_date: e.target.value })} /></div>
              <div><Label>Ishlab chiqaruvchi</Label><Input value={form.manufacturer} onChange={(e) => setForm({ ...form, manufacturer: e.target.value })} /></div>
              <div><Label>Davlat</Label><Input value={form.manufacturer_country} onChange={(e) => setForm({ ...form, manufacturer_country: e.target.value })} /></div>
              <div className="col-span-2"><Label>Harorat</Label><Input value={form.storage_temperature} onChange={(e) => setForm({ ...form, storage_temperature: e.target.value })} /></div>
              <div className="col-span-2"><Label>Tavsif</Label><Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
            </div>
            <Button type="submit" className="w-full" disabled={saving}>{saving ? "Saqlanmoqda..." : "Saqlash"}</Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default FactoryProducts;

import { useState, useEffect, useCallback, useRef } from "react";
import { fmtPrice } from "@/lib/utils";
import { api } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Search, Edit, Trash2, Download, Package, Globe, EyeOff, AlertTriangle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import * as XLSX from "xlsx";
import FactoryMedicineDialog, { FactoryMedicine } from "@/components/medicines/FactoryMedicineDialog";

const PAGE_SIZES = [50, 100];

const FactoryMedicines = () => {
  const [medicines, setMedicines] = useState<FactoryMedicine[]>([]);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<FactoryMedicine | null>(null);
  const [publishingId, setPublishingId] = useState<string | null>(null);
  const { toast } = useToast();
  const { user } = useAuth();
  const lowStockNotifiedRef = useRef(false);

  const fetchMedicines = useCallback(async () => {
    const fq = user?.factory_id ? `&factory_id=${user.factory_id}` : "";
    const data = await api.get<FactoryMedicine[]>(`/marketplace/products?limit=100000${fq}`).catch(() => null);
    setMedicines(data ?? []);
  }, [user?.factory_id]);

  useEffect(() => {
    if (user) fetchMedicines();
  }, [user?.id, fetchMedicines]);

  // Low-stock notification — sahifa yuklanganida bir marta
  useEffect(() => {
    if (medicines.length === 0 || lowStockNotifiedRef.current) return;
    const lowStock = medicines.filter((m) => m.stock_available <= m.min_order_quantity && m.min_order_quantity > 0);
    if (lowStock.length > 0) {
      lowStockNotifiedRef.current = true;
      toast({
        title: `⚠️ ${lowStock.length} ta dori zaxirasi kam`,
        description: lowStock.slice(0, 3).map((m) => `• ${m.name}: ${m.stock_available} ${m.unit}`).join("\n") +
          (lowStock.length > 3 ? `\n...va yana ${lowStock.length - 3} ta` : ""),
        variant: "destructive",
      });
    }
  }, [medicines]);

  useEffect(() => { setPage(1); }, [search, pageSize]);

  const filtered = medicines.filter(
    (m) =>
      m.name.toLowerCase().includes(search.toLowerCase()) ||
      (m.generic_name || "").toLowerCase().includes(search.toLowerCase()) ||
      (m.inn || "").toLowerCase().includes(search.toLowerCase()) ||
      (m.manufacturer || "").toLowerCase().includes(search.toLowerCase())
  );

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  const openNew = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const openEdit = (m: FactoryMedicine) => {
    setEditing(m);
    setDialogOpen(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm("O'chirishni tasdiqlaysizmi?")) return;
    try {
      await api.delete(`/marketplace/products/${id}`);
      toast({ title: "O'chirildi" });
      fetchMedicines();
    } catch (err: any) {
      toast({ title: "Xatolik", description: err.message, variant: "destructive" });
    }
  };

  const handleTogglePublish = async (m: FactoryMedicine) => {
    setPublishingId(m.id);
    try {
      const res = await api.patch<{ is_published: boolean; message: string }>(
        `/marketplace/products/${m.id}/publish`
      );
      toast({ title: res.message });
      setMedicines((prev) =>
        prev.map((med) => (med.id === m.id ? { ...med, is_published: res.is_published } : med))
      );
    } catch (err: any) {
      toast({ title: "Xatolik", description: err.message, variant: "destructive" });
    } finally {
      setPublishingId(null);
    }
  };

  const exportToExcel = () => {
    const rows = filtered.map((m, i) => ({
      "#": i + 1,
      "Nomi": m.name,
      "Generik nomi": m.generic_name || "",
      "INN": m.inn || "",
      "Kategoriya": m.category || "",
      "Ishlab chiqaruvchi": m.manufacturer || "",
      "Davlat": m.manufacturer_country || "",
      "Birlik": m.unit,
      "Narxi": m.price,
      "Zaxira": m.stock_available,
      "Partiya": m.batch_number || "",
      "Yaroqlilik": m.expire_date || "",
      "Harorat": m.storage_temperature || "",
      "Marketplace": m.is_published ? "Ha" : "Yo'q",
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Dorilar");
    XLSX.writeFile(wb, "zavod_dorilar.xlsx");
    toast({ title: "Yuklab olindi" });
  };

  return (
    <div className="space-y-4 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Dorilar</h1>
          <p className="page-description">Zavod/Distributor dorilar ro'yxati va Marketplace boshqaruvi</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={exportToExcel}>
            <Download className="w-4 h-4 mr-2" /> Excel
          </Button>
          <Button size="sm" onClick={openNew}>
            <Plus className="w-4 h-4 mr-2" /> Yangi dori
          </Button>
        </div>
      </div>

      {/* Stats badges */}
      <div className="flex gap-3 flex-wrap text-sm">
        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-muted text-muted-foreground">
          <Package className="w-3.5 h-3.5" />
          Jami: <strong>{filtered.length}</strong>
        </div>
        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-green-500/10 text-green-700 dark:text-green-400">
          <Globe className="w-3.5 h-3.5" />
          Marketplace'da: <strong>{filtered.filter((m) => m.is_published).length}</strong>
        </div>
        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-muted text-muted-foreground">
          <EyeOff className="w-3.5 h-3.5" />
          Yashirin: <strong>{filtered.filter((m) => !m.is_published).length}</strong>
        </div>
        {(() => {
          const lowCount = filtered.filter((m) => m.stock_available <= m.min_order_quantity && m.min_order_quantity > 0).length;
          return lowCount > 0 ? (
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-destructive/10 text-destructive">
              <AlertTriangle className="w-3.5 h-3.5" />
              Kam zaxira: <strong>{lowCount}</strong>
            </div>
          ) : null;
        })()}
      </div>

      {/* Search */}
      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input
          placeholder="Nom, INN, generik nom, ishlab chiqaruvchi..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9"
        />
      </div>

      {/* Table */}
      <div className="rounded-xl border border-border bg-card overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">#</TableHead>
              <TableHead>Nomi</TableHead>
              <TableHead>Kategoriya</TableHead>
              <TableHead>Ishlab chiqaruvchi</TableHead>
              <TableHead>Zaxira</TableHead>
              <TableHead>Narxi</TableHead>
              <TableHead>Yaroqlilik</TableHead>
              <TableHead>Marketplace</TableHead>
              <TableHead className="w-[90px]">Amallar</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {paginated.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="text-center py-10 text-muted-foreground">
                  Dorilar topilmadi
                </TableCell>
              </TableRow>
            ) : paginated.map((med, idx) => (
              <TableRow key={med.id}>
                <TableCell className="text-muted-foreground text-sm">
                  {(page - 1) * pageSize + idx + 1}
                </TableCell>

                {/* Name */}
                <TableCell>
                  <div>
                    <p className="font-medium text-sm">{med.name}</p>
                    {med.generic_name && (
                      <p className="text-xs text-muted-foreground">{med.generic_name}</p>
                    )}
                    {med.inn && (
                      <p className="text-xs text-muted-foreground/60 font-mono">INN: {med.inn}</p>
                    )}
                  </div>
                </TableCell>

                <TableCell className="text-sm">{med.category || "—"}</TableCell>
                <TableCell className="text-sm">{med.manufacturer || "—"}</TableCell>

                {/* Stock */}
                <TableCell>
                  <Badge
                    variant={med.stock_available <= med.min_order_quantity && med.min_order_quantity > 0 ? "destructive" : "default"}
                    className="text-xs"
                  >
                    {med.stock_available} {med.unit}
                  </Badge>
                </TableCell>

                <TableCell className="text-sm font-medium whitespace-nowrap">
                  {fmtPrice(Number(med.price))} so'm
                </TableCell>

                {/* Expire */}
                <TableCell className="text-sm">
                  {med.expire_date
                    ? <span className={new Date(med.expire_date) < new Date() ? "text-destructive font-medium" : ""}>
                        {med.expire_date}
                      </span>
                    : "—"}
                </TableCell>

                {/* Publish status + toggle */}
                <TableCell>
                  <Button
                    size="sm"
                    variant={med.is_published ? "default" : "outline"}
                    className="h-7 text-xs gap-1.5"
                    disabled={publishingId === med.id}
                    onClick={() => handleTogglePublish(med)}
                  >
                    {med.is_published
                      ? <><Globe className="w-3 h-3" /> Chiqarilgan</>
                      : <><EyeOff className="w-3 h-3" /> Chiqarish</>}
                  </Button>
                </TableCell>

                {/* Actions */}
                <TableCell>
                  <div className="flex gap-1">
                    <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => openEdit(med)}>
                      <Edit className="w-3.5 h-3.5" />
                    </Button>
                    <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => handleDelete(med.id)}>
                      <Trash2 className="w-3.5 h-3.5 text-destructive" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Pagination */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-sm">
        <div className="flex items-center gap-2 text-muted-foreground">
          <span>Jami: {filtered.length} ta dori</span>
          <span>|</span>
          <div className="flex items-center gap-1">
            <span>Ko'rsatish:</span>
            <Select value={String(pageSize)} onValueChange={(v) => { setPageSize(Number(v)); setPage(1); }}>
              <SelectTrigger className="w-20 h-8"><SelectValue /></SelectTrigger>
              <SelectContent>
                {PAGE_SIZES.map((s) => <SelectItem key={s} value={String(s)}>{s} ta</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Oldingi</Button>
          <span className="text-muted-foreground">{page} / {totalPages}</span>
          <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Keyingi</Button>
        </div>
      </div>

      <FactoryMedicineDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        medicine={editing}
        onSuccess={fetchMedicines}
      />
    </div>
  );
};

export default FactoryMedicines;

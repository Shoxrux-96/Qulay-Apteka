import { useEffect, useState } from "react";
import { fmtPrice } from "@/lib/utils";
import { api } from "@/lib/api";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Search, Plus, Edit, Trash2, Download, Package } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import MedicineDialog from "@/components/medicines/MedicineDialog";
import type { Medicine } from "@/pages/Medicines";
import * as XLSX from "xlsx";

function displayStock(stock: number, unit: string, unitQty?: number | null): string {
  if (!unitQty || unitQty <= 1 || unit === "dona") return `${Math.floor(stock)} ${unit}`;
  const packages = Math.floor(stock);
  const pieces = Math.round((stock - packages) * unitQty);
  if (pieces === 0) return `${packages} ${unit}`;
  return `${packages} ${unit} ${pieces} dona`;
}

const PAGE_SIZES = [50, 100];

const OwnerMedicines = () => {
  const [medicines, setMedicines] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingMedicine, setEditingMedicine] = useState<Medicine | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const { toast } = useToast();

  const fetchMedicines = async () => {
    try {
      const data = await api.get<any[]>("/medicines?limit=100000");
      setMedicines(data ?? []);
    } catch (e: any) {
      toast({ title: "Xatolik", description: e.message, variant: "destructive" });
    }
  };

  useEffect(() => { fetchMedicines(); }, []);
  useEffect(() => { setPage(1); }, [search, pageSize]);

  const handleDelete = async (id: string) => {
    if (!confirm("O'chirishni tasdiqlaysizmi?")) return;
    try {
      await api.delete(`/medicines/${id}`);
      toast({ title: "O'chirildi" });
      fetchMedicines();
    } catch (e: any) {
      toast({ title: "Xatolik", description: e.message, variant: "destructive" });
    }
  };

  const filtered = medicines.filter((m) =>
    (m.name || "").toLowerCase().includes(search.toLowerCase()) ||
    (m.generic_name || "").toLowerCase().includes(search.toLowerCase()) ||
    (m.manufacturer || "").toLowerCase().includes(search.toLowerCase()) ||
    (m.barcode || "").includes(search)
  );

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  const exportToExcel = () => {
    const rows = filtered.map((m, i) => ({
      "#": i + 1,
      "Nomi": m.name,
      "Generik nomi": m.generic_name || "",
      "Tavsif": m.description || "",
      "Kategoriya": m.category || "",
      "Ishlab chiqaruvchi": m.manufacturer || "",
      "Dorixona": m.pharmacy_name || "",
      "Narxi": m.price,
      "Tan narxi": m.cost_price,
      "Birlik": m.unit,
      "Birlikdagi soni": m.unit_quantity || "",
      "Ombor qoldig'i": displayStock(m.stock_quantity, m.unit, m.unit_quantity),
      "Retsept": m.requires_prescription ? "Retsept bilan" : "Retsepsiz",
      "Shtrix kod": m.barcode || "",
      "Yaroqlilik": m.expire_date || "",
      "Saqlash harorati": m.storage_temperature || "",
      "Holat": m.is_active ? "Faol" : "Nofaol",
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Dorilar");
    XLSX.writeFile(wb, "dorilar_royxati.xlsx");
    toast({ title: "Yuklab olindi" });
  };

  return (
    <div className="space-y-4 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Dorilar ro'yxati</h1>
          <p className="page-description">Barcha dorixonalardagi dorilar</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={exportToExcel}>
            <Download className="w-4 h-4 mr-2" /> Excel
          </Button>
          <Button size="sm" onClick={() => { setEditingMedicine(null); setDialogOpen(true); }}>
            <Plus className="w-4 h-4 mr-2" /> Yangi dori
          </Button>
        </div>
      </div>

      {/* Search */}
      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input className="pl-9" placeholder="Qidirish (nom, ishlab chiqaruvchi, shtrix kod)..." value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      {/* Table */}
      <div className="rounded-xl border border-border bg-card overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">#</TableHead>
              <TableHead className="w-12">Rasm</TableHead>
              <TableHead>Nomi</TableHead>
              <TableHead>Kategoriya</TableHead>
              <TableHead>Dorixona</TableHead>
              <TableHead>Ishlab chiqaruvchi</TableHead>
              <TableHead>Birlik</TableHead>
              <TableHead>Ombor</TableHead>
              <TableHead>Narxi</TableHead>
              <TableHead>Yaroqlilik</TableHead>
              <TableHead>Retsept</TableHead>
              <TableHead>Holat</TableHead>
              <TableHead className="w-[80px]">Amallar</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {paginated.length === 0 ? (
              <TableRow>
                <TableCell colSpan={13} className="text-center py-8 text-muted-foreground">
                  Dorilar topilmadi
                </TableCell>
              </TableRow>
            ) : paginated.map((m, idx) => (
              <TableRow key={m.id}>
                <TableCell className="text-muted-foreground text-sm">{(page - 1) * pageSize + idx + 1}</TableCell>

                {/* Image thumbnail */}
                <TableCell>
                  <div className="w-9 h-9 rounded border bg-muted flex items-center justify-center overflow-hidden shrink-0">
                    {m.image_url ? (
                      <img src={m.image_url} alt={m.name} className="w-full h-full object-cover" />
                    ) : (
                      <Package className="w-4 h-4 text-muted-foreground/40" />
                    )}
                  </div>
                </TableCell>

                {/* Name + generic + barcode */}
                <TableCell>
                  <div>
                    <p className="font-medium text-sm">{m.name}</p>
                    {m.generic_name && (
                      <p className="text-xs text-muted-foreground">{m.generic_name}</p>
                    )}
                    {m.barcode && (
                      <p className="text-xs text-muted-foreground/60 font-mono">{m.barcode}</p>
                    )}
                  </div>
                </TableCell>

                <TableCell className="text-sm">{m.category || "—"}</TableCell>
                <TableCell className="text-sm">{m.pharmacy_name || "—"}</TableCell>
                <TableCell className="text-sm">{m.manufacturer || "—"}</TableCell>

                {/* Unit */}
                <TableCell className="text-sm">
                  {m.unit_quantity && m.unit_quantity > 1
                    ? `${m.unit} (${m.unit_quantity} dona)`
                    : m.unit}
                </TableCell>

                {/* Stock */}
                <TableCell>
                  <Badge variant={m.stock_quantity <= m.min_stock_level ? "destructive" : "default"} className="text-xs whitespace-nowrap">
                    {displayStock(m.stock_quantity, m.unit, m.unit_quantity)}
                  </Badge>
                </TableCell>

                <TableCell className="text-sm font-medium whitespace-nowrap">
                  {fmtPrice(Number(m.price || 0))} so'm
                </TableCell>

                {/* Expire date */}
                <TableCell className="text-sm">
                  {m.expire_date
                    ? <span className={new Date(m.expire_date) < new Date() ? "text-destructive font-medium" : ""}>{m.expire_date}</span>
                    : "—"}
                </TableCell>

                <TableCell>
                  <Badge variant={m.requires_prescription ? "destructive" : "secondary"} className="text-xs">
                    {m.requires_prescription ? "Retseptli" : "Retsepsiz"}
                  </Badge>
                </TableCell>

                <TableCell>
                  <Badge variant={m.is_active ? "default" : "secondary"} className="text-xs">
                    {m.is_active ? "Faol" : "Nofaol"}
                  </Badge>
                </TableCell>

                <TableCell>
                  <div className="flex gap-1">
                    <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => { setEditingMedicine(m); setDialogOpen(true); }}>
                      <Edit className="w-3.5 h-3.5" />
                    </Button>
                    <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => handleDelete(m.id)}>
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
            <Select value={String(pageSize)} onValueChange={(v) => setPageSize(Number(v))}>
              <SelectTrigger className="w-20 h-8">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PAGE_SIZES.map((s) => (
                  <SelectItem key={s} value={String(s)}>{s} ta</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Oldingi
          </Button>
          <span className="text-muted-foreground">{page} / {totalPages}</span>
          <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>
            Keyingi
          </Button>
        </div>
      </div>

      <MedicineDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        medicine={editingMedicine}
        onSuccess={fetchMedicines}
      />
    </div>
  );
};

export default OwnerMedicines;

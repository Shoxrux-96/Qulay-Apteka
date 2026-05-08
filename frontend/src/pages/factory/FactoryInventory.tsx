import { useState, useEffect, useCallback } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Warehouse, AlertTriangle, CheckCircle, Search, Bell,
  Thermometer, Download, History, TrendingUp, TrendingDown,
} from "lucide-react";
import { differenceInDays, parseISO, format } from "date-fns";
import { fmtMoney, fmtFull } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import * as XLSX from "xlsx";

interface Product {
  id: string;
  name: string;
  generic_name?: string;
  inn?: string;
  unit: string;
  price: number;
  stock_available: number;
  min_order_quantity: number;
  storage_temperature?: string;
  expire_date?: string;
}

interface InventoryLog {
  id: string;
  product_name: string;
  product_unit: string;
  change_type: string;
  quantity: number;
  previous_stock: number;
  new_stock: number;
  reason?: string;
  created_at: string;
}

const PAGE_SIZES = [50, 100];

const FactoryInventory = () => {
  const [products, setProducts] = useState<Product[]>([]);
  const [logs, setLogs] = useState<InventoryLog[]>([]);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const { toast } = useToast();
  const { user } = useAuth();

  const fetchProducts = useCallback(async () => {
    if (!user) return;
    const fq = user.factory_id ? `&factory_id=${user.factory_id}` : "";
    const data = await api.get<Product[]>(`/marketplace/products?limit=100000${fq}`).catch(() => null);
    setProducts(data ?? []);
  }, [user?.factory_id]);

  const fetchLogs = useCallback(async () => {
    if (!user) return;
    const fq = user.factory_id ? `?factory_id=${user.factory_id}` : "";
    const data = await api.get<InventoryLog[]>(`/marketplace/products/inventory-logs${fq}&limit=200`).catch(() => null);
    setLogs(data ?? []);
  }, [user?.factory_id]);

  useEffect(() => {
    if (user) { fetchProducts(); fetchLogs(); }
  }, [user?.id]);

  const filtered = products.filter(
    (m) =>
      m.name.toLowerCase().includes(search.toLowerCase()) ||
      (m.inn || "").toLowerCase().includes(search.toLowerCase()) ||
      (m.generic_name || "").toLowerCase().includes(search.toLowerCase())
  );

  const lowStock = filtered.filter((m) => m.stock_available <= m.min_order_quantity && m.min_order_quantity > 0);
  const outOfStock = filtered.filter((m) => m.stock_available === 0);
  const totalValue = filtered.reduce((s, m) => s + m.price * m.stock_available, 0);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  const getExpiryInfo = (expireDate?: string) => {
    if (!expireDate) return null;
    const days = differenceInDays(parseISO(expireDate), new Date());
    if (days < 0)   return { label: "Muddati o'tgan", variant: "destructive" as const };
    if (days <= 5)  return { label: `${days} kun qoldi`, variant: "destructive" as const };
    if (days <= 30) return { label: `${days} kun qoldi`, variant: "secondary" as const };
    return null;
  };

  const exportToExcel = () => {
    const rows = filtered.map((m, i) => ({
      "#": i + 1,
      "Nomi": m.name,
      "INN": m.inn || "",
      "Zaxira": m.stock_available,
      "Birlik": m.unit,
      "Narxi": m.price,
      "Umumiy qiymat": m.price * m.stock_available,
      "Min zaxira": m.min_order_quantity,
      "Saqlash harorati": m.storage_temperature || "",
      "Yaroqlilik": m.expire_date || "",
      "Holat": m.stock_available === 0 ? "Tugagan" : m.stock_available <= m.min_order_quantity ? "Kam" : "Yetarli",
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Zavod Ombor");
    XLSX.writeFile(wb, "zavod_ombor.xlsx");
    toast({ title: "Yuklab olindi" });
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Omborxona</h1>
          <p className="page-description">
            Zaxira holati — kirim Dorilar sahifasidan, chiqim buyurtma tasdiqlanganida avtomatik amalga oshiriladi
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="Qidirish..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            />
          </div>
          <Button variant="outline" size="sm" onClick={exportToExcel}>
            <Download className="w-4 h-4 mr-2" /> Excel
          </Button>
        </div>
      </div>

      {/* Stats cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-accent"><Warehouse className="w-5 h-5 text-accent-foreground" /></div>
              <div>
                <p className="text-xs text-muted-foreground">Jami mahsulotlar</p>
                <p className="text-xl font-display font-bold">{filtered.length}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-destructive/10"><AlertTriangle className="w-5 h-5 text-destructive" /></div>
              <div>
                <p className="text-xs text-muted-foreground">Kam zaxira</p>
                <p className="text-xl font-display font-bold text-destructive">{lowStock.length}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-orange-500/10"><Bell className="w-5 h-5 text-orange-500" /></div>
              <div>
                <p className="text-xs text-muted-foreground">Tugagan</p>
                <p className="text-xl font-display font-bold text-orange-500">{outOfStock.length}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-green-500/10"><CheckCircle className="w-5 h-5 text-green-600" /></div>
              <div>
                <p className="text-xs text-muted-foreground">Ombor qiymati</p>
                <p className="text-sm font-display font-bold text-green-600">{fmtMoney(totalValue)} so'm</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Products table */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="font-display text-base">Mahsulotlar zaxirasi</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">#</TableHead>
                  <TableHead>Mahsulot</TableHead>
                  <TableHead>Mavjud zaxira</TableHead>
                  <TableHead>Min zaxira</TableHead>
                  <TableHead>Narxi</TableHead>
                  <TableHead>Ombor qiymati</TableHead>
                  <TableHead>Harorat</TableHead>
                  <TableHead>Yaroqlilik</TableHead>
                  <TableHead>Holat</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginated.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={9} className="text-center py-10 text-muted-foreground">
                      Mahsulotlar topilmadi
                    </TableCell>
                  </TableRow>
                ) : paginated.map((m, idx) => {
                  const expiry = getExpiryInfo(m.expire_date);
                  const isLow = m.stock_available <= m.min_order_quantity && m.min_order_quantity > 0;
                  const isEmpty = m.stock_available === 0;
                  return (
                    <TableRow key={m.id} className={isEmpty ? "bg-destructive/5" : isLow ? "bg-orange-500/5" : ""}>
                      <TableCell className="text-muted-foreground text-sm">{(page - 1) * pageSize + idx + 1}</TableCell>
                      <TableCell>
                        <div>
                          <p className="font-medium text-sm">{m.name}</p>
                          {m.generic_name && <p className="text-xs text-muted-foreground">{m.generic_name}</p>}
                          {m.inn && <p className="text-xs text-muted-foreground/60 font-mono">INN: {m.inn}</p>}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={isEmpty ? "destructive" : isLow ? "secondary" : "default"}
                          className="text-xs font-mono"
                        >
                          {m.stock_available} {m.unit}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {m.min_order_quantity > 0 ? `${m.min_order_quantity} ${m.unit}` : "—"}
                      </TableCell>
                      <TableCell className="text-sm whitespace-nowrap">
                        {fmtFull(Number(m.price))} so'm
                      </TableCell>
                      <TableCell className="text-sm font-medium whitespace-nowrap">
                        {fmtFull(m.price * m.stock_available)} so'm
                      </TableCell>
                      <TableCell className="text-sm">
                        {m.storage_temperature ? (
                          <span className="flex items-center gap-1 text-xs">
                            <Thermometer className="w-3 h-3 text-muted-foreground" />
                            {m.storage_temperature}
                          </span>
                        ) : "—"}
                      </TableCell>
                      <TableCell className="text-sm">
                        {expiry
                          ? <Badge variant={expiry.variant} className="text-xs">{expiry.label}</Badge>
                          : m.expire_date || "—"}
                      </TableCell>
                      <TableCell>
                        <Badge variant={isEmpty ? "destructive" : isLow ? "secondary" : "default"} className="text-xs">
                          {isEmpty ? "Tugagan" : isLow ? "Kam" : "Yetarli"}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          {/* Pagination */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-sm px-4 py-3 border-t">
            <div className="flex items-center gap-2 text-muted-foreground">
              <span>Jami: {filtered.length} ta mahsulot</span>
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
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>Oldingi</Button>
              <span className="text-muted-foreground">{page} / {totalPages}</span>
              <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>Keyingi</Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Movement history — tizim tomonidan to'ldiriladi */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="font-display text-base flex items-center gap-2">
            <History className="w-4 h-4" />
            Harakatlar tarixi
            <span className="text-xs font-normal text-muted-foreground ml-1">
              (tizim tomonidan avtomatik yuritiladi)
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Sana</TableHead>
                  <TableHead>Mahsulot</TableHead>
                  <TableHead>Turi</TableHead>
                  <TableHead>Miqdor</TableHead>
                  <TableHead>Oldin → Keyin</TableHead>
                  <TableHead>Sabab</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {logs.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                      Harakatlar tarixi bo'sh
                    </TableCell>
                  </TableRow>
                ) : logs.slice(0, 100).map((log) => (
                  <TableRow key={log.id}>
                    <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                      {format(new Date(log.created_at), "dd.MM.yyyy HH:mm")}
                    </TableCell>
                    <TableCell className="text-sm font-medium">{log.product_name}</TableCell>
                    <TableCell>
                      {log.change_type === "in" ? (
                        <Badge className="text-xs bg-green-500/10 text-green-700 border-green-200 gap-1">
                          <TrendingUp className="w-3 h-3" /> Kirim
                        </Badge>
                      ) : (
                        <Badge variant="destructive" className="text-xs gap-1">
                          <TrendingDown className="w-3 h-3" /> Chiqim
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-sm font-mono font-medium">
                      <span className={log.change_type === "in" ? "text-green-600" : "text-destructive"}>
                        {log.change_type === "in" ? "+" : "−"}{log.quantity} {log.product_unit}
                      </span>
                    </TableCell>
                    <TableCell className="text-sm font-mono text-muted-foreground">
                      {log.previous_stock} → <span className="font-semibold text-foreground">{log.new_stock}</span>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground max-w-[220px] truncate">
                      {log.reason || "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default FactoryInventory;

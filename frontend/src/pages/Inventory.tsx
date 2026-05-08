import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Warehouse, AlertTriangle, CheckCircle, Search, Bell, Thermometer, Download } from "lucide-react";
import { differenceInDays, parseISO, format } from "date-fns";
import { fmtPrice } from "@/lib/utils";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import * as XLSX from "xlsx";

const PAGE_SIZES = [50, 100];

/**
 * stock_quantity (float, original_unit da) ni odam tushunadigan formatda ko'rsatish.
 * Masalan: 14999.5 pachka, unit_quantity=10 → "14999 pachka 5 dona"
 */
function displayStock(stock: number, unit: string, unitQty?: number | null): string {
  if (!unitQty || unitQty <= 1 || unit === "dona") {
    return `${Math.floor(stock)} ${unit}`;
  }
  const packages = Math.floor(stock);
  const pieces = Math.round((stock - packages) * unitQty);
  if (pieces === 0) return `${packages} ${unit}`;
  return `${packages} ${unit} ${pieces} dona`;
}

/** Ombor holati: to'liq quti hisobida solishtirish */
function isLowStock(stock: number, minLevel: number): boolean {
  return Math.floor(stock) <= Math.floor(minLevel);
}

const LOG_TYPE_LABEL: Record<string, string> = {
  in: "Kirim",
  out: "Chiqim",
  sale: "Sotuv",
  adjust: "Tuzatish",
  adjustment: "Tuzatish",
};
const LOG_TYPE_VARIANT: Record<string, "default" | "destructive" | "secondary"> = {
  in: "default",
  out: "destructive",
  sale: "destructive",
  adjust: "secondary",
  adjustment: "secondary",
};

const Inventory = () => {
  const [medicines, setMedicines] = useState<any[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const { user } = useAuth();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const { toast } = useToast();

  useEffect(() => {
    const fetchData = async () => {
      try {
        const q = user?.branch_id
          ? `?limit=100000&branch_id=${user.branch_id}`
          : user?.pharmacy_id
            ? `?limit=100000&pharmacy_id=${user.pharmacy_id}`
            : "?limit=100000";
        const qlogs = user?.branch_id
          ? `?limit=100&branch_id=${user.branch_id}`
          : user?.pharmacy_id
            ? `?limit=100&pharmacy_id=${user.pharmacy_id}`
            : "?limit=100";

        const [meds, allLogs] = await Promise.all([
          api.get<any[]>(`/medicines${q}`),
          // So'nggi 100 ta ombor harakati
          api.get<any[]>(`/medicines/logs${qlogs}`).catch(() => [] as any[]),
        ]);

        // If pharmacy admin (no branch_id) show only pharmacy-level meds (branch_id == null)
        const medsList = (meds ?? []).filter((m: any) => {
          if (user?.branch_id) return m.stock_quantity > 0;
          if (user?.pharmacy_id && !user.branch_id) return !m.branch_id && m.stock_quantity > 0;
          return m.stock_quantity > 0;
        });
        setMedicines(medsList);
        setLogs(allLogs ?? []);
      } catch {
        // silently fail
      }
    };
    fetchData();
  }, []);

  const filtered = medicines.filter(
    (m) =>
      m.name.toLowerCase().includes(search.toLowerCase()) ||
      (m.generic_name || "").toLowerCase().includes(search.toLowerCase()),
  );

  const lowStock = filtered.filter((m) => isLowStock(Number(m.stock_quantity), Number(m.min_stock_level)));

  const getExpiryInfo = (expireDate: string | null) => {
    if (!expireDate) return null;
    const days = differenceInDays(parseISO(expireDate), new Date());
    if (days <= 1) return { label: "1 kun qoldi!", variant: "destructive" as const };
    if (days <= 5) return { label: `${days} kun qoldi`, variant: "destructive" as const };
    if (days <= 10) return { label: `${days} kun qoldi`, variant: "secondary" as const };
    return null;
  };

  const expiringMeds = filtered.filter((m) => getExpiryInfo(m.expire_date));

  useEffect(() => { setPage(1); }, [search, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  const exportToExcel = () => {
    const rows = filtered.map((m, i) => ({
      "#": i + 1,
      "Nomi": m.name,
      "Generik nomi": m.generic_name || "",
      "Qoldiq": displayStock(Number(m.stock_quantity), m.unit, m.unit_quantity),
      "Sotuv narxi": m.price,
      "Saqlash harorati": m.storage_temperature || "",
      "Yaroqlilik": m.expire_date || "",
      "Holat": isLowStock(Number(m.stock_quantity), Number(m.min_stock_level)) ? "Kam" : "Yetarli",
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Ombor");
    XLSX.writeFile(wb, "ombor_royxati.xlsx");
    toast({ title: "Yuklab olindi" });
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Ombor boshqaruvi</h1>
          <p className="page-description">Ombordagi dorilar va yaroqlilik muddatlari</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="Qidirish..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Button variant="outline" size="sm" onClick={exportToExcel}>
            <Download className="w-4 h-4 mr-2" /> Excel
          </Button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-accent">
                <Warehouse className="w-5 h-5 text-accent-foreground" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Ombordagi dorilar</p>
                <p className="text-xl font-display font-bold">{filtered.length}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-destructive/10">
                <AlertTriangle className="w-5 h-5 text-destructive" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Kam qoldiq</p>
                <p className="text-xl font-display font-bold">{lowStock.length}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-destructive/10">
                <Bell className="w-5 h-5 text-destructive" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Muddati tugayotgan</p>
                <p className="text-xl font-display font-bold">{expiringMeds.length}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-accent">
                <CheckCircle className="w-5 h-5 text-accent-foreground" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Yetarli qoldiq</p>
                <p className="text-xl font-display font-bold">{filtered.length - lowStock.length}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Expiry alerts */}
      {expiringMeds.length > 0 && (
        <Card className="border-destructive/50">
          <CardHeader>
            <CardTitle className="font-display text-base flex items-center gap-2">
              <Bell className="w-4 h-4 text-destructive animate-pulse" />
              Yaroqlilik muddati tugayotgan dorilar
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="rounded-lg border border-border overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Dori nomi</TableHead>
                    <TableHead>Yaroqlilik muddati</TableHead>
                    <TableHead>Qolgan kun</TableHead>
                    <TableHead>Qoldiq</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {expiringMeds.map((m) => {
                    const info = getExpiryInfo(m.expire_date)!;
                    return (
                      <TableRow key={m.id}>
                        <TableCell className="font-medium">{m.name}</TableCell>
                        <TableCell>{m.expire_date}</TableCell>
                        <TableCell>
                          <Badge variant={info.variant}>{info.label}</Badge>
                        </TableCell>
                        <TableCell>
                          {displayStock(Number(m.stock_quantity), m.unit, m.unit_quantity)}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Main inventory table */}
      <Card>
        <CardHeader>
          <CardTitle className="font-display text-base">Ombordagi dorilar ro'yxati</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-lg border border-border overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>#</TableHead>
                  <TableHead>Dori nomi</TableHead>
                  <TableHead>Qoldiq miqdori</TableHead>
                  <TableHead>Min. qoldiq</TableHead>
                  <TableHead>Sotuv narxi</TableHead>
                  <TableHead>Saqlash harorati</TableHead>
                  <TableHead>Yaroqlilik</TableHead>
                  <TableHead>Holat</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginated.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                      Omborda dori topilmadi
                    </TableCell>
                  </TableRow>
                ) : paginated.map((m, idx) => {
                  const expiry = getExpiryInfo(m.expire_date);
                  const low = isLowStock(Number(m.stock_quantity), Number(m.min_stock_level));
                  const stockLabel = displayStock(Number(m.stock_quantity), m.unit, m.unit_quantity);
                  const minLabel = displayStock(Number(m.min_stock_level), m.unit, m.unit_quantity);
                  return (
                    <TableRow key={m.id}>
                      <TableCell className="text-muted-foreground">{(page - 1) * pageSize + idx + 1}</TableCell>
                      <TableCell>
                        <div>
                          <p className="font-medium">{m.name}</p>
                          <p className="text-xs text-muted-foreground">{m.generic_name || ""}</p>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant={low ? "destructive" : "default"}>
                          {stockLabel}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">{minLabel}</TableCell>
                      <TableCell>{fmtPrice(Number(m.price))} so'm</TableCell>
                      <TableCell>
                        {m.storage_temperature ? (
                          <span className="flex items-center gap-1 text-sm">
                            <Thermometer className="w-3.5 h-3.5 text-muted-foreground" />
                            {m.storage_temperature}
                          </span>
                        ) : "—"}
                      </TableCell>
                      <TableCell>
                        {expiry
                          ? <Badge variant={expiry.variant}>{expiry.label}</Badge>
                          : m.expire_date || "—"}
                      </TableCell>
                      <TableCell>
                        <Badge variant={low ? "destructive" : "secondary"}>
                          {low ? "Kam" : "Yetarli"}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  );
                })}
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
        </CardContent>
      </Card>

      {/* Recent inventory logs */}
      <Card>
        <CardHeader>
          <CardTitle className="font-display text-base">So'nggi ombor harakatlari</CardTitle>
        </CardHeader>
        <CardContent>
          {logs.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">
              Hali harakatlar yo'q
            </p>
          ) : (
            <div className="rounded-lg border border-border overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Dori</TableHead>
                    <TableHead>Turi</TableHead>
                    <TableHead>Miqdor (ajratilgan)</TableHead>
                    <TableHead>Oldingi qoldiq</TableHead>
                    <TableHead>Yangi qoldiq</TableHead>
                    <TableHead>Sabab</TableHead>
                    <TableHead>Sana</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {logs.map((log) => {
                    const med = medicines.find((m) => m.id === log.medicine_id);
                    const unit = med?.unit || "";
                    const uq = med?.unit_quantity;
                    return (
                      <TableRow key={log.id}>
                        <TableCell className="font-medium">{med?.name || log.medicine_id}</TableCell>
                        <TableCell>
                          <Badge variant={LOG_TYPE_VARIANT[log.change_type] ?? "secondary"}>
                            {LOG_TYPE_LABEL[log.change_type] ?? log.change_type}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {displayStock(Number(log.quantity), unit, uq)}
                        </TableCell>
                        <TableCell className="text-muted-foreground text-sm">
                          {displayStock(Number(log.previous_stock), unit, uq)}
                        </TableCell>
                        <TableCell className="text-muted-foreground text-sm">
                          {displayStock(Number(log.new_stock), unit, uq)}
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {log.reason || "—"}
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {format(new Date(log.created_at), "dd.MM.yyyy HH:mm")}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default Inventory;

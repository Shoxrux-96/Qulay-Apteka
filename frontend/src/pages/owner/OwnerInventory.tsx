import { useEffect, useState } from "react";
import { fmtPrice } from "@/lib/utils";
import { api } from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Search, Bell, Thermometer, Warehouse, AlertTriangle, Download } from "lucide-react";
import { differenceInDays, parseISO, format } from "date-fns";
import { useToast } from "@/hooks/use-toast";
import * as XLSX from "xlsx";

const PAGE_SIZES = [50, 100];

const OwnerInventory = () => {
  const [medicines, setMedicines] = useState<any[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const { toast } = useToast();

  useEffect(() => {
    const fetchAll = async () => {
      try {
        const meds = await api.get<any[]>("/medicines?limit=100000");
        setMedicines((meds ?? []).filter((m: any) => m.stock_quantity > 0));
        setLogs([]);
      } catch {
        // silently fail
      }
    };
    fetchAll();
  }, []);

  const filtered = medicines.filter((m) =>
    m.name.toLowerCase().includes(search.toLowerCase()) ||
    (m.generic_name || "").toLowerCase().includes(search.toLowerCase()) ||
    (m.pharmacy_name || "").toLowerCase().includes(search.toLowerCase())
  );

  const getExpiryInfo = (expireDate: string | null) => {
    if (!expireDate) return null;
    const days = differenceInDays(parseISO(expireDate), new Date());
    if (days <= 1) return { label: "1 kun qoldi!", variant: "destructive" as const, days };
    if (days <= 5) return { label: `${days} kun qoldi`, variant: "destructive" as const, days };
    if (days <= 10) return { label: `${days} kun qoldi`, variant: "secondary" as const, days };
    return null;
  };

  const expiringMeds = filtered.filter((m) => getExpiryInfo(m.expire_date));
  const lowStock = filtered.filter((m) => m.stock_quantity <= m.min_stock_level);

  const filteredLogs = logs.filter((l) =>
    (l.medicines?.name || "").toLowerCase().includes(search.toLowerCase()) ||
    (l.reason || "").toLowerCase().includes(search.toLowerCase())
  );

  useEffect(() => { setPage(1); }, [search, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  const exportToExcel = () => {
    const rows = filtered.map((m, i) => ({
      "#": i + 1,
      "Nomi": m.name,
      "Generik nomi": m.generic_name || "",
      "Dorixona": m.pharmacy_name || "",
      "Qoldiq": m.stock_quantity,
      "Birlik": m.unit,
      "Sotuv narxi": m.price,
      "Saqlash harorati": m.storage_temperature || "",
      "Yaroqlilik": m.expire_date || "",
      "Holat": m.stock_quantity <= m.min_stock_level ? "Kam" : "Yetarli",
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Ombor");
    XLSX.writeFile(wb, "ombor_royxati.xlsx");
    toast({ title: "Yuklab olindi" });
  };

  const typeLabel = (t: string) => {
    const map: Record<string, string> = { in: "Kirim", out: "Chiqim", adjustment: "Tuzatish" };
    return map[t] || t;
  };

  const typeVariant = (t: string) => {
    if (t === "in") return "default" as const;
    if (t === "out") return "destructive" as const;
    return "secondary" as const;
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Omborxona nazorati</h1>
          <p className="page-description">Barcha dorixonalardagi ombor holati</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input className="pl-9" placeholder="Qidirish..." value={search} onChange={(e) => setSearch(e.target.value)} />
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
              <div className="p-2.5 rounded-lg bg-accent"><Warehouse className="w-5 h-5 text-accent-foreground" /></div>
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
              <div className="p-2.5 rounded-lg bg-destructive/10"><AlertTriangle className="w-5 h-5 text-destructive" /></div>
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
              <div className="p-2.5 rounded-lg bg-destructive/10"><Bell className="w-5 h-5 text-destructive" /></div>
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
              <div className="p-2.5 rounded-lg bg-accent"><Thermometer className="w-5 h-5 text-accent-foreground" /></div>
              <div>
                <p className="text-sm text-muted-foreground">So'nggi harakatlar</p>
                <p className="text-xl font-display font-bold">{logs.length}</p>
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
              Yaroqlilik muddati tugayotgan dorilar — Bildirishnoma!
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="rounded-lg border border-border overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Dori nomi</TableHead>
                    <TableHead>Dorixona</TableHead>
                    <TableHead>Yaroqlilik</TableHead>
                    <TableHead>Bildirishnoma</TableHead>
                    <TableHead>Qoldiq</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {expiringMeds.map((m) => {
                    const info = getExpiryInfo(m.expire_date)!;
                    return (
                      <TableRow key={m.id}>
                        <TableCell className="font-medium">{m.name}</TableCell>
                        <TableCell>{m.pharmacy_name || "—"}</TableCell>
                        <TableCell>{m.expire_date}</TableCell>
                        <TableCell><Badge variant={info.variant}>{info.label}</Badge></TableCell>
                        <TableCell>{m.stock_quantity} {m.unit}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      <Tabs defaultValue="stock">
        <TabsList>
          <TabsTrigger value="stock">Ombordagi dorilar</TabsTrigger>
          <TabsTrigger value="logs">Harakatlar tarixi</TabsTrigger>
        </TabsList>

        <TabsContent value="stock" className="mt-4 space-y-4">
          <div className="rounded-xl border border-border bg-card overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>#</TableHead>
                  <TableHead>Dori nomi</TableHead>
                  <TableHead>Dorixona</TableHead>
                  <TableHead>Qoldiq</TableHead>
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
                  return (
                    <TableRow key={m.id}>
                      <TableCell className="text-muted-foreground">{(page - 1) * pageSize + idx + 1}</TableCell>
                      <TableCell>
                        <div>
                          <p className="font-medium">{m.name}</p>
                          <p className="text-xs text-muted-foreground">{m.generic_name || ""}</p>
                        </div>
                      </TableCell>
                      <TableCell>{m.pharmacy_name || "—"}</TableCell>
                      <TableCell>
                        <Badge variant={m.stock_quantity <= m.min_stock_level ? "destructive" : "default"}>
                          {m.stock_quantity} {m.unit}
                        </Badge>
                      </TableCell>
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
                        {expiry ? <Badge variant={expiry.variant}>{expiry.label}</Badge> : m.expire_date || "—"}
                      </TableCell>
                      <TableCell>
                        <Badge variant={m.stock_quantity <= m.min_stock_level ? "destructive" : "secondary"}>
                          {m.stock_quantity <= m.min_stock_level ? "Kam" : "Yetarli"}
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
        </TabsContent>

        <TabsContent value="logs" className="mt-4">
          <div className="rounded-xl border border-border bg-card overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Sana</TableHead>
                  <TableHead>Dori nomi</TableHead>
                  <TableHead>Dorixona</TableHead>
                  <TableHead>Turi</TableHead>
                  <TableHead>Miqdor</TableHead>
                  <TableHead>Oldingi</TableHead>
                  <TableHead>Yangi</TableHead>
                  <TableHead>Sabab</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredLogs.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                      Ma'lumot topilmadi
                    </TableCell>
                  </TableRow>
                ) : filteredLogs.map((l) => (
                  <TableRow key={l.id}>
                    <TableCell className="text-sm">{format(new Date(l.created_at), "dd.MM.yyyy HH:mm")}</TableCell>
                    <TableCell className="font-medium">{l.medicines?.name || "—"}</TableCell>
                    <TableCell>{l.medicines?.pharmacies?.name || "—"}</TableCell>
                    <TableCell><Badge variant={typeVariant(l.change_type)}>{typeLabel(l.change_type)}</Badge></TableCell>
                    <TableCell>{l.quantity}</TableCell>
                    <TableCell>{l.previous_stock}</TableCell>
                    <TableCell>{l.new_stock}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{l.reason || "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default OwnerInventory;

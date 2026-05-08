import { useEffect, useState, useMemo } from "react";
import { fmtPrice } from "@/lib/utils";
import { api } from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Search, Download, BarChart3, X } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import * as XLSX from "xlsx";
import {
  BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend
} from "recharts";

const PAGE_SIZES = [50, 100];

const OwnerSales = () => {
  const [saleItems, setSaleItems] = useState<any[]>([]);
  const [medicines, setMedicines] = useState<any[]>([]);
  const [pharmacies, setPharmacies] = useState<any[]>([]);
  const [sales, setSales] = useState<any[]>([]);
  const [barcodeSearch, setBarcodeSearch] = useState("");
  const [selectedMedicine, setSelectedMedicine] = useState<any>(null);
  const [phPage, setPhPage] = useState(1);
  const [phPageSize, setPhPageSize] = useState(50);
  const [period, setPeriod] = useState<"monthly" | "yearly">("monthly");
  const { toast } = useToast();

  useEffect(() => {
    const fetchAll = async () => {
      const [salesRes, medsRes, pharmsRes] = await Promise.all([
        api.get<any[]>("/sales?limit=500"),
        api.get<any[]>("/medicines?limit=500"),
        api.get<any[]>("/pharmacies?limit=200"),
      ]);
      setSales(salesRes ?? []);
      setSaleItems([]);
      setMedicines(medsRes ?? []);
      setPharmacies(pharmsRes ?? []);
    };
    fetchAll();
  }, []);

  // Search pharmacy by INN
  const searchResults = useMemo(() => {
    if (!barcodeSearch.trim()) return [];
    const q = barcodeSearch.toLowerCase();
    return pharmacies.filter(
      (ph) =>
        ph.inn?.toLowerCase().includes(q) ||
        ph.name?.toLowerCase().includes(q)
    );
  }, [barcodeSearch, pharmacies]);

  // When user selects a pharmacy from search
  const handleSelectPharmacy = (ph: any) => {
    setSelectedMedicine(ph); // reusing state name for selected pharmacy
    setBarcodeSearch("");
  };

  // Chart data for selected pharmacy
  const pharmacyChartData = useMemo(() => {
    if (!selectedMedicine) return { timeRevenue: [], countRevenue: [] };

    const phSales = sales.filter((s) => s.pharmacy_id === selectedMedicine.id);

    // Group by month
    const grouped: Record<string, { revenue: number; count: number }> = {};
    phSales.forEach((sale) => {
      const date = new Date(sale.created_at);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
      if (!grouped[key]) grouped[key] = { revenue: 0, count: 0 };
      grouped[key].revenue += Number(sale.total_amount);
      grouped[key].count += 1;
    });

    // Count sold medicines from sale_items
    const phSaleIds = new Set(phSales.map((s) => s.id));
    const phItems = saleItems.filter((si) => phSaleIds.has(si.sale_id));
    const itemGrouped: Record<string, number> = {};
    phItems.forEach((item) => {
      const date = new Date(item.sales?.created_at || item.created_at);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
      if (!itemGrouped[key]) itemGrouped[key] = 0;
      itemGrouped[key] += Number(item.quantity);
    });

    const allKeys = new Set([...Object.keys(grouped), ...Object.keys(itemGrouped)]);
    const sorted = Array.from(allKeys)
      .sort()
      .map((month) => ({
        month,
        revenue: grouped[month]?.revenue || 0,
        count: grouped[month]?.count || 0,
        soldItems: itemGrouped[month] || 0,
      }));

    return { timeRevenue: sorted, countRevenue: sorted };
  }, [selectedMedicine, sales, saleItems]);

  // Export chart data to Excel
  const exportChartToExcel = () => {
    if (!selectedMedicine || !pharmacyChartData.timeRevenue.length) return;
    const rows = pharmacyChartData.timeRevenue.map((d) => ({
      "Oy": d.month,
      "Sotuvlar soni": d.count,
      "Sotilgan dorilar soni": d.soldItems,
      "Daromad (so'm)": d.revenue,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, selectedMedicine.name);
    XLSX.writeFile(wb, `${selectedMedicine.name}_statistika.xlsx`);
    toast({ title: "Diagramma ma'lumotlari yuklab olindi" });
  };

  // Default: pharmacy sales summary
  const pharmacySummary = useMemo(() => {
    const now = new Date();
    return pharmacies.map((ph) => {
      const phSales = sales.filter((s) => s.pharmacy_id === ph.id);

      const monthlySales = phSales.filter((s) => {
        const d = new Date(s.created_at);
        return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
      });

      const yearlySales = phSales.filter((s) => {
        const d = new Date(s.created_at);
        return d.getFullYear() === now.getFullYear();
      });

      const current = period === "monthly" ? monthlySales : yearlySales;

      return {
        id: ph.id,
        name: ph.name,
        inn: ph.inn || "—",
        salesCount: current.length,
        totalRevenue: current.reduce((sum: number, s: any) => sum + Number(s.total_amount), 0),
      };
    });
  }, [pharmacies, sales, period]);

  const exportPharmacySummary = () => {
    const rows = pharmacySummary.map((ph, i) => ({
      "#": i + 1,
      "Dorixona": ph.name,
      "INN": ph.inn,
      "Sotuvlar soni": ph.salesCount,
      "Umumiy daromad (so'm)": ph.totalRevenue,
      "Davr": period === "monthly" ? "Oylik" : "Yillik",
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Dorixonalar");
    XLSX.writeFile(wb, "dorixonalar_sotuvlari.xlsx");
    toast({ title: "Yuklab olindi" });
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Sotuvlar</h1>
          <p className="page-description">Dorixonalar va dorilar bo'yicha sotuvlar tahlili</p>
        </div>
      </div>

      {/* Pharmacy search by INN */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-primary" />
            Dorixona INN bo'yicha sotuvlar tahlili
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Dorixona INN yoki nomi bo'yicha qidiring..."
              value={barcodeSearch}
              onChange={(e) => setBarcodeSearch(e.target.value)}
              className="pl-9"
              autoComplete="off"
            />
            {searchResults.length > 0 && (
              <div className="absolute z-50 top-full left-0 right-0 mt-1 bg-popover border border-border rounded-lg shadow-lg max-h-48 overflow-auto">
                {searchResults.map((ph) => (
                  <button
                    key={ph.id}
                    className="w-full text-left px-4 py-2.5 hover:bg-accent text-sm flex justify-between items-center"
                    onClick={() => handleSelectPharmacy(ph)}
                  >
                    <span className="font-medium">{ph.name}</span>
                    <span className="text-muted-foreground text-xs">INN: {ph.inn || "—"}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {selectedMedicine && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Badge variant="secondary" className="text-sm">
                    {selectedMedicine.name}
                  </Badge>
                  {selectedMedicine.inn && (
                    <span className="text-xs text-muted-foreground">INN: {selectedMedicine.inn}</span>
                  )}
                  <Button variant="ghost" size="sm" onClick={() => setSelectedMedicine(null)}>
                    <X className="w-4 h-4" />
                  </Button>
                </div>
                <Button variant="outline" size="sm" onClick={exportChartToExcel} disabled={!pharmacyChartData.timeRevenue.length}>
                  <Download className="w-4 h-4 mr-2" /> Excel
                </Button>
              </div>

              {pharmacyChartData.timeRevenue.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">Bu dorixona bo'yicha sotuvlar topilmadi</p>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* Chart 1: Time vs Revenue */}
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm">Vaqt bo'yicha daromad</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="h-64">
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart data={pharmacyChartData.timeRevenue}>
                            <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                            <XAxis dataKey="month" className="text-xs" tick={{ fill: 'hsl(var(--muted-foreground))' }} />
                            <YAxis tick={{ fill: 'hsl(var(--muted-foreground))' }} />
                            <Tooltip
                              contentStyle={{
                                backgroundColor: 'hsl(var(--card))',
                                border: '1px solid hsl(var(--border))',
                                borderRadius: '8px',
                                color: 'hsl(var(--foreground))',
                              }}
                              formatter={(value: number) => [`${fmtPrice(value)} so'm`, "Daromad"]}
                            />
                            <Line
                              type="monotone"
                              dataKey="revenue"
                              stroke="hsl(var(--primary))"
                              strokeWidth={2}
                              dot={{ fill: 'hsl(var(--primary))' }}
                              name="Daromad"
                            />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Chart 2: Sold items count and Revenue */}
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm">Sotilgan dorilar soni va daromad</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="h-64">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={pharmacyChartData.countRevenue}>
                            <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                            <XAxis dataKey="month" tick={{ fill: 'hsl(var(--muted-foreground))' }} />
                            <YAxis yAxisId="left" tick={{ fill: 'hsl(var(--muted-foreground))' }} />
                            <YAxis yAxisId="right" orientation="right" tick={{ fill: 'hsl(var(--muted-foreground))' }} />
                            <Tooltip
                              contentStyle={{
                                backgroundColor: 'hsl(var(--card))',
                                border: '1px solid hsl(var(--border))',
                                borderRadius: '8px',
                                color: 'hsl(var(--foreground))',
                              }}
                              formatter={(value: number, name: string) => [
                                name === "Dorilar soni" ? `${value} dona` : `${fmtPrice(value)} so'm`,
                                name
                              ]}
                            />
                            <Legend />
                            <Bar yAxisId="left" dataKey="soldItems" fill="hsl(var(--chart-2))" name="Dorilar soni" radius={[4, 4, 0, 0]} />
                            <Bar yAxisId="right" dataKey="revenue" fill="hsl(var(--chart-1))" name="Daromad" radius={[4, 4, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </CardContent>
                  </Card>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Default: Pharmacy sales summary */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <CardTitle className="text-base">Dorixonalar bo'yicha sotuvlar</CardTitle>
            <div className="flex items-center gap-2">
              <Tabs value={period} onValueChange={(v) => setPeriod(v as "monthly" | "yearly")}>
                <TabsList className="h-8">
                  <TabsTrigger value="monthly" className="text-xs px-3">Oylik</TabsTrigger>
                  <TabsTrigger value="yearly" className="text-xs px-3">Yillik</TabsTrigger>
                </TabsList>
              </Tabs>
              <Button variant="outline" size="sm" onClick={exportPharmacySummary}>
                <Download className="w-4 h-4 mr-2" /> Excel
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="rounded-b-xl overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12">#</TableHead>
                  <TableHead>Dorixona</TableHead>
                  <TableHead>INN</TableHead>
                  <TableHead>Sotuvlar soni</TableHead>
                  <TableHead>Umumiy daromad</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pharmacySummary.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                      Dorixonalar topilmadi
                    </TableCell>
                  </TableRow>
                ) : pharmacySummary.slice((phPage - 1) * phPageSize, phPage * phPageSize).map((ph, idx) => (
                  <TableRow key={ph.id}>
                    <TableCell className="text-muted-foreground">{(phPage - 1) * phPageSize + idx + 1}</TableCell>
                    <TableCell className="font-medium">{ph.name}</TableCell>
                    <TableCell className="text-muted-foreground text-sm">{ph.inn}</TableCell>
                    <TableCell>
                      <Badge variant="secondary">{ph.salesCount} ta</Badge>
                    </TableCell>
                    <TableCell className="font-semibold">{fmtPrice(ph.totalRevenue)} so'm</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          {/* Pagination */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-sm p-4">
            <div className="flex items-center gap-2 text-muted-foreground">
              <span>Jami: {pharmacySummary.length} ta</span>
              <span>|</span>
              <div className="flex items-center gap-1">
                <span>Ko'rsatish:</span>
                <Select value={String(phPageSize)} onValueChange={(v) => { setPhPageSize(Number(v)); setPhPage(1); }}>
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
              <Button variant="outline" size="sm" disabled={phPage <= 1} onClick={() => setPhPage(phPage - 1)}>
                Oldingi
              </Button>
              <span className="text-muted-foreground">{phPage} / {Math.max(1, Math.ceil(pharmacySummary.length / phPageSize))}</span>
              <Button variant="outline" size="sm" disabled={phPage >= Math.ceil(pharmacySummary.length / phPageSize)} onClick={() => setPhPage(phPage + 1)}>
                Keyingi
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default OwnerSales;

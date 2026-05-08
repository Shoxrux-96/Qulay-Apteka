import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { fmtMoney } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, LineChart, Line,
} from "recharts";
import {
  DollarSign, TrendingUp, TrendingDown, Package, AlertTriangle, Clock,
  ShoppingCart, Banknote, CreditCard, Building2,
} from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const COLORS = [
  "hsl(168, 70%, 38%)", "hsl(210, 80%, 55%)", "hsl(38, 92%, 50%)",
  "hsl(280, 65%, 55%)", "hsl(0, 72%, 55%)", "hsl(140, 60%, 40%)",
];

const OwnerReports = () => {
  const [pharmacies, setPharmacies] = useState<any[]>([]);
  const [innSearch, setInnSearch] = useState<string>("");
  const [selectedPharmacy, setSelectedPharmacy] = useState<string>("all");
  const [period, setPeriod] = useState<"daily" | "monthly" | "yearly">("monthly");

  // Financial
  const [salesByPeriod, setSalesByPeriod] = useState<any[]>([]);
  const [paymentMethodData, setPaymentMethodData] = useState<any[]>([]);
  const [totalRevenue, setTotalRevenue] = useState(0);
  const [totalCost, setTotalCost] = useState(0);
  const [totalSalesCount, setTotalSalesCount] = useState(0);

  // Inventory
  const [lowStockMeds, setLowStockMeds] = useState<any[]>([]);
  const [expiringMeds, setExpiringMeds] = useState<any[]>([]);
  const [topSoldMeds, setTopSoldMeds] = useState<any[]>([]);
  const [leastSoldMeds, setLeastSoldMeds] = useState<any[]>([]);
  const [categoryData, setCategoryData] = useState<any[]>([]);
  const [totalStock, setTotalStock] = useState(0);

  // Branch
  const [branchStats, setBranchStats] = useState<any[]>([]);

  useEffect(() => {
    api.get<any[]>("/pharmacies?limit=200").then((data) => setPharmacies(data ?? [])).catch(() => {});
  }, []);

  useEffect(() => {
    fetchFinancial();
    fetchInventory();
    fetchBranches();
  }, [selectedPharmacy, period]);

  const fetchFinancial = async () => {
    const params = selectedPharmacy !== "all" ? `?pharmacy_id=${selectedPharmacy}&limit=1000` : "?limit=1000";
    const sales = await api.get<any[]>(`/sales${params}`).catch(() => []);
    
    if (!sales || sales.length === 0) {
      setTotalSalesCount(0);
      setTotalRevenue(0);
      setSalesByPeriod([]);
      return;
    }

    setTotalSalesCount(sales.length);
    const rev = sales.reduce((s, sale) => s + Number(sale.total_amount || 0), 0);
    setTotalRevenue(rev);

    const periodMap: Record<string, number> = {};
    sales.forEach((s) => {
      let key: string;
      const d = new Date(s.created_at);
      if (period === "daily") key = d.toLocaleDateString("uz-UZ");
      else if (period === "monthly") key = d.toLocaleDateString("uz-UZ", { year: "numeric", month: "short" });
      else key = d.getFullYear().toString();
      periodMap[key] = (periodMap[key] || 0) + Number(s.total_amount || 0);
    });
    setSalesByPeriod(Object.entries(periodMap).slice(0, period === "daily" ? 14 : 12).reverse().map(([name, total]) => ({ name, total })));

    const pmMap: Record<string, number> = {};
    sales.forEach((s) => {
      const pm = s.payment_method || "naqd";
      pmMap[pm] = (pmMap[pm] || 0) + Number(s.total_amount);
    });
    setPaymentMethodData(Object.entries(pmMap).map(([name, value]) => ({
      name: name === "naqd" ? "Naqd" : name === "karta" ? "Karta" : name === "online" ? "Online" : name, value,
    })));

    const medParams = selectedPharmacy !== "all" ? `?pharmacy_id=${selectedPharmacy}&limit=500` : "?limit=500";
    const meds = await api.get<any[]>(`/medicines${medParams}`).catch(() => null);
    setTotalCost((meds ?? []).reduce((s, m) => s + Number(m.cost_price || 0) * (m.stock_quantity || 0), 0));
  };

  const fetchInventory = async () => {
    const medParams = selectedPharmacy !== "all" ? `?pharmacy_id=${selectedPharmacy}&limit=500` : "?limit=500";
    const medicines = await api.get<any[]>(`/medicines${medParams}`).catch(() => null);
    if (!medicines) return;

    const sorted = [...medicines].sort((a, b) => (a.stock_quantity || 0) - (b.stock_quantity || 0));
    setTotalStock(medicines.reduce((s, m) => s + (m.stock_quantity || 0), 0));
    setLowStockMeds(sorted.filter((m) => (m.stock_quantity || 0) <= (m.min_stock_level || 0)).slice(0, 10));

    const now = new Date();
    const in30 = new Date(now.getTime() + 30 * 86400000);
    setExpiringMeds(
      medicines.filter((m) => m.expire_date && new Date(m.expire_date) <= in30 && new Date(m.expire_date) >= now)
        .sort((a, b) => new Date(a.expire_date!).getTime() - new Date(b.expire_date!).getTime()).slice(0, 10)
    );

    const catMap: Record<string, number> = {};
    medicines.forEach((m) => { const c = m.category || "Boshqa"; catMap[c] = (catMap[c] || 0) + 1; });
    setCategoryData(Object.entries(catMap).map(([name, value]) => ({ name, value })));

    const topQuery = new URLSearchParams({ limit: "30" });
    if (selectedPharmacy !== "all") topQuery.set("pharmacy_id", selectedPharmacy);
    const top = await api.get<any[]>(`/reports/sales/top-medicines?${topQuery.toString()}`).catch(() => []);
    const ranked = (top ?? [])
      .map((t) => ({
        ...t,
        total_quantity: Number(t.total_quantity || 0),
        total_revenue: Number(t.total_revenue || 0),
      }))
      .sort((a, b) => b.total_quantity - a.total_quantity);
    setTopSoldMeds(ranked.slice(0, 10));
    setLeastSoldMeds([...ranked].reverse().slice(0, 10));
  };

  const fetchBranches = async () => {
    const branches = await api.get<any[]>("/branches?limit=500").catch(() => null);
    if (!branches) return;

    const filtered = selectedPharmacy !== "all" ? branches.filter((b) => b.pharmacy_id === selectedPharmacy) : branches;
    const salesParams = selectedPharmacy !== "all" ? `?pharmacy_id=${selectedPharmacy}&limit=1000` : "?limit=1000";
    const sales = await api.get<any[]>(`/sales${salesParams}`).catch(() => []);

    const stats = filtered.map((b) => {
      const branchSales = (sales ?? []).filter((s) => s.branch_id === b.id);
      const revenue = branchSales.reduce((s, sale) => s + Number(sale.total_amount || 0), 0);
      return { name: b.name, revenue, active: b.is_active };
    }).sort((a, b) => b.revenue - a.revenue);

    setBranchStats(stats);
  };

  const profit = totalRevenue - totalCost;

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="page-title">Hisobotlar</h1>
          <p className="page-description">Dorixonalar bo'yicha to'liq analitika</p>
        </div>
        <div className="flex gap-3">
          <div className="flex flex-col gap-1">
            <label className="text-xs text-muted-foreground">Dorixona INN</label>
            <input
              type="text"
              placeholder="INN kiritish..."
              value={innSearch}
              onChange={(e) => {
                const val = e.target.value;
                setInnSearch(val);
                if (val.trim()) {
                  const matched = pharmacies.find(p => p.inn?.includes(val));
                  setSelectedPharmacy(matched?.id || "all");
                } else {
                  setSelectedPharmacy("all");
                }
              }}
              className="px-3 py-2 border border-border rounded-lg text-sm bg-background focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>
          <Select value={period} onValueChange={(v) => setPeriod(v as any)}>
            <SelectTrigger className="w-[140px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="daily">Kunlik</SelectItem>
              <SelectItem value="monthly">Oylik</SelectItem>
              <SelectItem value="yearly">Yillik</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <Tabs defaultValue="financial" className="space-y-6">
        <TabsList className="grid w-full grid-cols-4 max-w-lg">
          <TabsTrigger value="financial">💰 Moliyaviy</TabsTrigger>
          <TabsTrigger value="inventory">📦 Ombor</TabsTrigger>
          <TabsTrigger value="branches">🏢 Filiallar</TabsTrigger>
          <TabsTrigger value="analytics">📊 Analitika</TabsTrigger>
        </TabsList>

        {/* ========== FINANCIAL ========== */}
        <TabsContent value="financial" className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="border-l-4 border-l-primary">
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Jami daromad</p>
                <p className="text-xl font-bold mt-1">{fmtMoney(totalRevenue)} <span className="text-sm font-normal">so'm</span></p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Sotuvlar soni</p>
                <p className="text-xl font-bold mt-1">{totalSalesCount}</p>
              </CardContent>
            </Card>
            <Card className={profit >= 0 ? "border-l-4 border-l-green-500" : "border-l-4 border-l-destructive"}>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Taxminiy foyda</p>
                <p className="text-xl font-bold mt-1">{fmtMoney(profit)} <span className="text-sm font-normal">so'm</span></p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Ombor qiymati</p>
                <p className="text-xl font-bold mt-1">{fmtMoney(totalCost)} <span className="text-sm font-normal">so'm</span></p>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Card className="lg:col-span-2">
              <CardHeader><CardTitle className="text-base">{period === "daily" ? "Kunlik" : period === "monthly" ? "Oylik" : "Yillik"} sotuvlar</CardTitle></CardHeader>
              <CardContent>
                {salesByPeriod.length === 0 ? (
                  <p className="text-center text-muted-foreground py-12">Ma'lumot yo'q</p>
                ) : (
                  <ResponsiveContainer width="100%" height={300}>
                    <LineChart data={salesByPeriod}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                      <XAxis dataKey="name" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                      <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} />
                      <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "8px" }}
                        formatter={(v: number) => [`${v.toLocaleString()} so'm`, "Sotuv"]} />
                      <Line type="monotone" dataKey="total" stroke="hsl(var(--primary))" strokeWidth={2} dot={{ r: 4 }} />
                    </LineChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle className="text-base">To'lov usullari</CardTitle></CardHeader>
              <CardContent>
                {paymentMethodData.length === 0 ? (
                  <p className="text-center text-muted-foreground py-12">Ma'lumot yo'q</p>
                ) : (
                  <ResponsiveContainer width="100%" height={300}>
                    <PieChart>
                      <Pie data={paymentMethodData} cx="50%" cy="50%" outerRadius={90} dataKey="value"
                        label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`} labelLine={false}>
                        {paymentMethodData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                      </Pie>
                      <Tooltip formatter={(v: number) => [`${v.toLocaleString()} so'm`]} />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* ========== INVENTORY ========== */}
        <TabsContent value="inventory" className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Card className="border-l-4 border-l-primary">
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Jami qoldiq</p>
                <p className="text-xl font-bold mt-1">{totalStock.toLocaleString()} dona</p>
              </CardContent>
            </Card>
            <Card className="border-l-4 border-l-destructive">
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Kam qoldiq</p>
                <p className="text-xl font-bold mt-1">{lowStockMeds.length}</p>
              </CardContent>
            </Card>
            <Card className="border-l-4 border-l-yellow-500">
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Muddati yaqin (30 kun)</p>
                <p className="text-xl font-bold mt-1">{expiringMeds.length}</p>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader className="flex flex-row items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-destructive" />
                <CardTitle className="text-base">Kam qoldiq dorilar</CardTitle>
              </CardHeader>
              <CardContent>
                {lowStockMeds.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-8">Barcha dorilar yetarli</p>
                ) : (
                  <Table>
                    <TableHeader><TableRow><TableHead>Dori</TableHead><TableHead className="text-right">Qoldiq</TableHead><TableHead className="text-right">Min</TableHead></TableRow></TableHeader>
                    <TableBody>
                      {lowStockMeds.map((m) => (
                        <TableRow key={m.id}>
                          <TableCell className="font-medium">{m.name}</TableCell>
                          <TableCell className="text-right"><Badge variant={m.stock_quantity === 0 ? "destructive" : "secondary"}>{m.stock_quantity}</Badge></TableCell>
                          <TableCell className="text-right text-muted-foreground">{m.min_stock_level}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center gap-2">
                <Clock className="w-4 h-4 text-yellow-600" />
                <CardTitle className="text-base">Muddati yaqinlashgan dorilar</CardTitle>
              </CardHeader>
              <CardContent>
                {expiringMeds.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-8">Hozircha yo'q</p>
                ) : (
                  <Table>
                    <TableHeader><TableRow><TableHead>Dori</TableHead><TableHead className="text-right">Yaroqlilik</TableHead><TableHead className="text-right">Qoldiq</TableHead></TableRow></TableHeader>
                    <TableBody>
                      {expiringMeds.map((m) => {
                        const days = Math.ceil((new Date(m.expire_date!).getTime() - Date.now()) / 86400000);
                        return (
                          <TableRow key={m.id}>
                            <TableCell className="font-medium">{m.name}</TableCell>
                            <TableCell className="text-right"><Badge variant={days <= 5 ? "destructive" : "secondary"}>{days} kun</Badge></TableCell>
                            <TableCell className="text-right">{m.stock_quantity}</TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader><CardTitle className="text-base">Kategoriya taqsimoti</CardTitle></CardHeader>
              <CardContent>
                {categoryData.length === 0 ? <p className="text-center text-muted-foreground py-12">Ma'lumot yo'q</p> : (
                  <ResponsiveContainer width="100%" height={280}>
                    <PieChart><Pie data={categoryData} cx="50%" cy="50%" outerRadius={90} dataKey="value"
                      label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`} labelLine={false}>
                      {categoryData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                    </Pie><Tooltip /></PieChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>
            <div className="space-y-4">
              <Card>
                <CardHeader><CardTitle className="text-base">🔥 Eng ko'p sotilgan</CardTitle></CardHeader>
                <CardContent className="p-0">
                  {topSoldMeds.length === 0 ? <p className="text-sm text-muted-foreground text-center py-6">Ma'lumot yo'q</p> : (
                    <div className="divide-y divide-border">
                      {topSoldMeds.slice(0, 5).map((m, i) => (
                        <div key={i} className="flex justify-between items-center px-4 py-2.5">
                          <span className="text-sm">{i + 1}. {m.name}</span>
                          <Badge variant="secondary">{m.total_quantity} dona</Badge>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
              <Card>
                <CardHeader><CardTitle className="text-base">📉 Eng kam sotilgan</CardTitle></CardHeader>
                <CardContent className="p-0">
                  {leastSoldMeds.length === 0 ? <p className="text-sm text-muted-foreground text-center py-6">Ma'lumot yo'q</p> : (
                    <div className="divide-y divide-border">
                      {leastSoldMeds.slice(0, 5).map((m, i) => (
                        <div key={i} className="flex justify-between items-center px-4 py-2.5">
                          <span className="text-sm">{i + 1}. {m.name}</span>
                          <Badge variant="outline">{m.total_quantity} dona</Badge>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>

        {/* ========== BRANCHES ========== */}
        <TabsContent value="branches" className="space-y-6">
          <Card>
            <CardHeader><CardTitle className="text-base">Filiallar bo'yicha daromad</CardTitle></CardHeader>
            <CardContent>
              {branchStats.length === 0 ? (
                <p className="text-center text-muted-foreground py-12">Ma'lumot yo'q</p>
              ) : (
                <ResponsiveContainer width="100%" height={350}>
                  <BarChart data={branchStats} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis type="number" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                    <YAxis type="category" dataKey="name" width={150} stroke="hsl(var(--muted-foreground))" fontSize={11} />
                    <Tooltip formatter={(v: number) => [`${v.toLocaleString()} so'm`, "Daromad"]}
                      contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "8px" }} />
                    <Bar dataKey="revenue" fill="hsl(var(--primary))" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-base">Filiallar jadvali</CardTitle></CardHeader>
            <CardContent>
              {branchStats.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">Ma'lumot yo'q</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>#</TableHead>
                      <TableHead>Filial</TableHead>
                      <TableHead className="text-right">Daromad</TableHead>
                      <TableHead className="text-center">Holat</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {branchStats.map((b, i) => (
                      <TableRow key={i}>
                        <TableCell>{i + 1}</TableCell>
                        <TableCell className="font-medium">{b.name}</TableCell>
                        <TableCell className="text-right font-semibold">{b.revenue.toLocaleString()} so'm</TableCell>
                        <TableCell className="text-center">
                          <Badge variant={b.active ? "default" : "secondary"}>{b.active ? "Faol" : "Nofaol"}</Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ========== ANALYTICS ========== */}
        <TabsContent value="analytics" className="space-y-6">
          <Card>
            <CardHeader><CardTitle className="text-base">Sotuv tendensiyasi</CardTitle></CardHeader>
            <CardContent>
              {salesByPeriod.length === 0 ? <p className="text-center text-muted-foreground py-12">Ma'lumot yo'q</p> : (
                <ResponsiveContainer width="100%" height={350}>
                  <BarChart data={salesByPeriod}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="name" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                    <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} />
                    <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "8px" }}
                      formatter={(v: number) => [`${v.toLocaleString()} so'm`, "Sotuv"]} />
                    <Bar dataKey="total" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader><CardTitle className="text-base">Eng ko'p sotilgan top 10</CardTitle></CardHeader>
              <CardContent>
                {topSoldMeds.length === 0 ? <p className="text-center text-muted-foreground py-8">Ma'lumot yo'q</p> : (
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={topSoldMeds.slice(0, 10)} layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                      <XAxis type="number" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                      <YAxis type="category" dataKey="name" width={120} stroke="hsl(var(--muted-foreground))" fontSize={10} />
                      <Tooltip formatter={(v: number) => [`${v} dona`, "Sotildi"]} />
                      <Bar dataKey="total_quantity" fill="hsl(168, 70%, 38%)" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle className="text-base">To'lov usullari taqsimoti</CardTitle></CardHeader>
              <CardContent>
                {paymentMethodData.length === 0 ? <p className="text-center text-muted-foreground py-8">Ma'lumot yo'q</p> : (
                  <div className="space-y-4 pt-4">
                    {paymentMethodData.map((pm, i) => {
                      const total = paymentMethodData.reduce((s, p) => s + p.value, 0);
                      const pct = total > 0 ? (pm.value / total) * 100 : 0;
                      return (
                        <div key={i} className="space-y-1.5">
                          <div className="flex justify-between text-sm">
                            <span className="flex items-center gap-2">
                              {pm.name === "Naqd" ? <Banknote className="w-4 h-4" /> : <CreditCard className="w-4 h-4" />}
                              {pm.name}
                            </span>
                            <span className="font-medium">{pm.value.toLocaleString()} so'm ({pct.toFixed(1)}%)</span>
                          </div>
                          <div className="w-full h-2 rounded-full bg-muted overflow-hidden">
                            <div className="h-full rounded-full" style={{ width: `${pct}%`, background: COLORS[i % COLORS.length] }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default OwnerReports;

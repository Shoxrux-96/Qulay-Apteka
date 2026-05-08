import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { fmtMoney, fmtFull } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, AreaChart, Area,
} from "recharts";
import {
  Package, TrendingUp, DollarSign, ShoppingBag,
  Warehouse, AlertTriangle, Download,
} from "lucide-react";
import * as XLSX from "xlsx";

const MONTHS = ["Yan", "Fev", "Mar", "Apr", "May", "Iyn", "Iyl", "Avg", "Sen", "Okt", "Noy", "Dek"];

const FactoryReports = () => {
  const { user } = useAuth();
  const fq = user?.factory_id ? `&factory_id=${user.factory_id}` : "";
  const fqOnly = user?.factory_id ? `?factory_id=${user.factory_id}` : "";

  const { data: products = [] } = useQuery({
    queryKey: ["factory-products-report", user?.factory_id],
    queryFn: () => api.get<any[]>(`/marketplace/products?limit=500${fq}`).catch(() => []),
  });

  const { data: orders = [] } = useQuery({
    queryKey: ["factory-orders-report", user?.factory_id],
    queryFn: () => api.get<any[]>(`/orders?limit=1000`).catch(() => []),
  });

  const { data: logs = [] } = useQuery({
    queryKey: ["factory-inventory-logs-report", user?.factory_id],
    queryFn: () => api.get<any[]>(`/marketplace/products/inventory-logs${fqOnly || "?"}&limit=1000`).catch(() => []),
  });

  const stats = useMemo(() => {
    const prods = products as any[];
    const ords = orders as any[];
    const totalStock = prods.reduce((s, p) => s + (p.stock_available || 0), 0);
    const totalValue = prods.reduce((s, p) => s + Number(p.price || 0) * (p.stock_available || 0), 0);
    const lowStock = prods.filter((p) => p.stock_available <= (p.min_order_quantity || 0) && (p.min_order_quantity || 0) > 0).length;
    const outOfStock = prods.filter((p) => p.stock_available === 0).length;
    const deliveredOrders = ords.filter((o) => o.status === "delivered");
    const totalRevenue = deliveredOrders.reduce((s, o) => s + Number(o.total_amount || 0), 0);
    const pendingOrders = ords.filter((o) => o.status === "pending").length;
    return { totalProducts: prods.length, totalStock, totalValue, lowStock, outOfStock, totalRevenue, pendingOrders };
  }, [products, orders]);

  // Monthly order revenue (last 12 months)
  const monthlyData = useMemo(() => {
    const now = new Date();
    const map: Record<string, { name: string; daromad: number; buyurtma: number }> = {};
    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${d.getMonth()}`;
      map[key] = { name: `${MONTHS[d.getMonth()]} ${d.getFullYear()}`, daromad: 0, buyurtma: 0 };
    }
    for (const o of orders as any[]) {
      if (o.status !== "delivered") continue;
      const d = new Date(o.created_at);
      const key = `${d.getFullYear()}-${d.getMonth()}`;
      if (!map[key]) continue;
      map[key].daromad += Number(o.total_amount || 0);
      map[key].buyurtma += 1;
    }
    return Object.values(map);
  }, [orders]);

  // Top products by ordered quantity
  const topProducts = useMemo(() => {
    const counter: Record<string, { name: string; qty: number; revenue: number }> = {};
    for (const o of orders as any[]) {
      if (o.status === "cancelled") continue;
      for (const item of (o.items || [])) {
        const name = item.product_name || item.product_id;
        if (!counter[item.product_id]) counter[item.product_id] = { name, qty: 0, revenue: 0 };
        counter[item.product_id].qty += item.quantity;
        counter[item.product_id].revenue += Number(item.total_price || 0);
      }
    }
    return Object.values(counter).sort((a, b) => b.revenue - a.revenue).slice(0, 10);
  }, [orders]);

  // Stock movement (last 20 log entries)
  const recentLogs = useMemo(() => (logs as any[]).slice(0, 20), [logs]);

  const exportExcel = () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(monthlyData.map(r => ({
      Oy: r.name, "Daromad (so'm)": r.daromad, "Buyurtmalar soni": r.buyurtma,
    }))), "Oylik");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(topProducts.map(r => ({
      Mahsulot: r.name, "Sotilgan miqdor": r.qty, "Daromad (so'm)": r.revenue,
    }))), "Top mahsulotlar");
    XLSX.writeFile(wb, `zavod_hisoboti_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl md:text-2xl font-bold">Hisobotlar</h1>
          <p className="text-sm text-muted-foreground">Mahsulotlar, buyurtmalar va ombor statistikasi</p>
        </div>
        <Button variant="outline" size="sm" onClick={exportExcel}>
          <Download className="w-4 h-4 mr-2" /> Excel
        </Button>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
        {[
          { label: "Jami mahsulotlar", value: stats.totalProducts, icon: Package, color: "text-primary", bg: "bg-primary/10" },
          { label: "Ombordagi zaxira", value: fmtFull(stats.totalStock), icon: Warehouse, color: "text-blue-600", bg: "bg-blue-50" },
          { label: "Yetkazilgan daromad", value: `${fmtMoney(stats.totalRevenue)} so'm`, icon: DollarSign, color: "text-green-600", bg: "bg-green-50" },
          { label: "Kutilayotgan buyurtma", value: stats.pendingOrders, icon: ShoppingBag, color: "text-yellow-600", bg: "bg-yellow-50" },
        ].map(({ label, value, icon: Icon, color, bg }) => (
          <div key={label} className="rounded-xl border bg-card p-4 flex items-center gap-3">
            <div className={`w-10 h-10 rounded-xl ${bg} flex items-center justify-center flex-shrink-0`}>
              <Icon className={`w-5 h-5 ${color}`} />
            </div>
            <div className="min-w-0">
              <p className="text-lg font-bold truncate">{value}</p>
              <p className="text-xs text-muted-foreground leading-tight">{label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Alerts */}
      {(stats.lowStock > 0 || stats.outOfStock > 0) && (
        <div className="flex flex-wrap gap-3">
          {stats.lowStock > 0 && (
            <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-yellow-200 bg-yellow-50 text-yellow-800 text-sm">
              <AlertTriangle className="w-4 h-4" />
              <span><strong>{stats.lowStock}</strong> ta mahsulot kam zaxirada</span>
            </div>
          )}
          {stats.outOfStock > 0 && (
            <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-red-200 bg-red-50 text-red-700 text-sm">
              <AlertTriangle className="w-4 h-4" />
              <span><strong>{stats.outOfStock}</strong> ta mahsulot tugagan</span>
            </div>
          )}
        </div>
      )}

      {/* Ombor qiymati */}
      <div className="rounded-xl border bg-gradient-to-r from-primary/5 to-primary/10 p-4 flex items-center justify-between">
        <div>
          <p className="text-xs text-muted-foreground font-medium">Ombor umumiy qiymati</p>
          <p className="text-2xl font-bold text-primary">{fmtMoney(stats.totalValue)} so'm</p>
          <p className="text-xs text-muted-foreground mt-0.5">Barcha mahsulot narxi × zaxira miqdori</p>
        </div>
        <TrendingUp className="w-10 h-10 text-primary/30" />
      </div>

      {/* Monthly revenue chart */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Oylik daromad (so'nggi 12 oy)</CardTitle>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={260}>
            <AreaChart data={monthlyData}>
              <defs>
                <linearGradient id="gradDaromad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.15} />
                  <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="name" stroke="hsl(var(--muted-foreground))" fontSize={10} angle={-30} textAnchor="end" height={55} />
              <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} tickFormatter={v => `${(v/1000).toFixed(0)}K`} />
              <Tooltip
                contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "8px", fontSize: "12px" }}
                formatter={(v: number) => [`${v.toLocaleString()} so'm`, "Daromad"]}
              />
              <Area dataKey="daromad" name="Daromad" stroke="hsl(var(--primary))" fill="url(#gradDaromad)" strokeWidth={2} dot={false} />
            </AreaChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Top products by revenue */}
      {topProducts.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Top mahsulotlar (daromad bo'yicha)</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={topProducts.slice(0, 7)} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" horizontal={false} />
                <XAxis type="number" stroke="hsl(var(--muted-foreground))" fontSize={11} tickFormatter={v => `${(v/1000).toFixed(0)}K`} />
                <YAxis type="category" dataKey="name" stroke="hsl(var(--muted-foreground))" fontSize={11} width={100} />
                <Tooltip
                  contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "8px", fontSize: "12px" }}
                  formatter={(v: number) => [`${v.toLocaleString()} so'm`, "Daromad"]}
                />
                <Bar dataKey="revenue" name="Daromad" fill="hsl(var(--primary))" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}

      {/* Top products table */}
      {topProducts.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Mahsulotlar hisoboti</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="rounded-b-xl overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>#</TableHead>
                    <TableHead>Mahsulot nomi</TableHead>
                    <TableHead className="text-right">Sotilgan miqdor</TableHead>
                    <TableHead className="text-right">Daromad</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {topProducts.map((p, i) => (
                    <TableRow key={i}>
                      <TableCell className="text-muted-foreground text-sm">{i + 1}</TableCell>
                      <TableCell className="font-medium text-sm">{p.name}</TableCell>
                      <TableCell className="text-right text-sm">{p.qty.toLocaleString()}</TableCell>
                      <TableCell className="text-right font-semibold text-primary text-sm">
                        {fmtFull(p.revenue)} so'm
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Recent stock movements */}
      {recentLogs.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">So'nggi ombor harakatlari</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="rounded-b-xl overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Sana</TableHead>
                    <TableHead>Mahsulot</TableHead>
                    <TableHead>Tur</TableHead>
                    <TableHead className="text-right">Miqdor</TableHead>
                    <TableHead className="text-right">Yangi zaxira</TableHead>
                    <TableHead>Sabab</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recentLogs.map((log: any) => (
                    <TableRow key={log.id}>
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                        {new Date(log.created_at).toLocaleDateString("uz-UZ")}
                      </TableCell>
                      <TableCell className="text-sm font-medium">{log.product_name || "—"}</TableCell>
                      <TableCell>
                        <Badge className={log.change_type === "in"
                          ? "bg-green-100 text-green-800 border-green-200 border text-xs"
                          : "bg-red-100 text-red-800 border-red-200 border text-xs"
                        }>
                          {log.change_type === "in" ? "Kirim" : "Chiqim"}
                        </Badge>
                      </TableCell>
                      <TableCell className={`text-right text-sm font-semibold ${log.change_type === "in" ? "text-green-600" : "text-red-600"}`}>
                        {log.change_type === "in" ? "+" : "-"}{log.quantity}
                      </TableCell>
                      <TableCell className="text-right text-sm">{log.new_stock}</TableCell>
                      <TableCell className="text-xs text-muted-foreground max-w-[160px] truncate">{log.reason || "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default FactoryReports;

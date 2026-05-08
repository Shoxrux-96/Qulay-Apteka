import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import StatCard from "./StatCard";
import { fmtMoney } from "@/lib/utils";
import { ShoppingCart, TrendingUp, Pill, AlertTriangle, CreditCard, Activity } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer,
} from "recharts";

const AdminDashboard = () => {
  const [stats, setStats] = useState({
    totalSales: 0,
    totalRevenue: 0,
    totalMedicines: 0,
    lowStockCount: 0,
  });
  const [monthlySales, setMonthlySales] = useState<{ month: string; sales: number; revenue: number }[]>([]);

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const [sales, medicines, lowStock] = await Promise.all([
          api.get<any[]>("/sales?limit=1000").catch(() => []),
          api.get<any[]>("/medicines?limit=500").catch(() => []),
          api.get<any[]>("/medicines?low_stock=true&limit=500").catch(() => []),
        ]);

        const salesArr = sales ?? [];
        const totalRevenue = salesArr.reduce((sum: number, s: any) => sum + Number(s.total_amount || 0), 0);

        setStats({
          totalSales: salesArr.length,
          totalRevenue,
          totalMedicines: (medicines ?? []).length,
          lowStockCount: (lowStock ?? []).length,
        });

        // Monthly sales data (last 7 months)
        const months = ["Yan", "Fev", "Mar", "Apr", "May", "Iyn", "Iyl", "Avg", "Sen", "Okt", "Noy", "Dek"];
        const now = new Date();
        const monthly = [];
        for (let i = 6; i >= 0; i--) {
          const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
          const y = d.getFullYear();
          const m = d.getMonth();
          const filtered = salesArr.filter((s: any) => {
            const sd = new Date(s.created_at || s.sale_date);
            return sd.getFullYear() === y && sd.getMonth() === m;
          });
          monthly.push({
            month: months[m],
            sales: filtered.length,
            revenue: filtered.reduce((sum: number, s: any) => sum + Number(s.total_amount || 0), 0),
          });
        }
        setMonthlySales(monthly);
      } catch {
        // silently fail
      }
    };

    fetchStats();
  }, []);

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="page-header">
        <h1 className="page-title">Admin Dashboard</h1>
        <p className="page-description">Tizim bo'yicha umumiy statistika va nazorat</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Jami dorilar" value={stats.totalMedicines} icon={Pill} />
        <StatCard title="Sotuvlar soni" value={stats.totalSales} icon={ShoppingCart} />
        <StatCard
          title="Jami daromad"
          value={`${fmtMoney(stats.totalRevenue)} so'm`}
          icon={TrendingUp}
          variant="primary"
        />
        <StatCard
          title="Kam qoldiq"
          value={stats.lowStockCount}
          icon={AlertTriangle}
          variant={stats.lowStockCount > 0 ? "destructive" : "default"}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="font-display text-base flex items-center gap-2">
              <Activity className="w-4 h-4" /> Oylik sotuvlar soni
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={monthlySales}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="month" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
                <Tooltip
                  contentStyle={{
                    background: "hsl(var(--card))",
                    border: "1px solid hsl(var(--border))",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="sales" name="Sotuvlar" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="font-display text-base flex items-center gap-2">
              <CreditCard className="w-4 h-4" /> Oylik daromad tendensiyasi
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={260}>
              <LineChart data={monthlySales}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="month" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                <YAxis
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={12}
                  tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`}
                />
                <Tooltip
                  contentStyle={{
                    background: "hsl(var(--card))",
                    border: "1px solid hsl(var(--border))",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                  formatter={(value: number) => [`${value.toLocaleString()} so'm`, "Daromad"]}
                />
                <Line
                  type="monotone"
                  dataKey="revenue"
                  stroke="hsl(var(--primary))"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

    </div>
  );
};

export default AdminDashboard;

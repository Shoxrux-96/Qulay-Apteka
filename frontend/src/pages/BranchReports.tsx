import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { fmtMoney } from "@/lib/utils";
import { useAuth } from "@/hooks/useAuth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell,
} from "recharts";
import { GitBranch, TrendingUp, Package, Users, ShoppingCart } from "lucide-react";

const COLORS = [
  "hsl(168,70%,38%)", "hsl(210,80%,55%)", "hsl(38,92%,50%)",
  "hsl(280,65%,55%)", "hsl(0,72%,55%)", "hsl(140,60%,40%)",
];

interface BranchStat {
  id: string;
  name: string;
  phone: string | null;
  address: string | null;
  is_active: boolean;
  stir: string | null;
  revenue: number;
  salesCount: number;
  medicineCount: number;
  staffCount: number;
}

const BranchReports = () => {
  const { user } = useAuth();
  const [stats, setStats] = useState<BranchStat[]>([]);
  const [period, setPeriod] = useState<"daily" | "monthly" | "yearly">("monthly");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user?.pharmacy_id) return;
    fetchAll();
  }, [user?.pharmacy_id, period]);

  const fetchAll = async () => {
    setLoading(true);
    try {
      const pharmacyId = user!.pharmacy_id;
      const [branches, allSales, allMeds, allUsers] = await Promise.all([
        api.get<any[]>(`/branches?pharmacy_id=${pharmacyId}&limit=200`).catch(() => []),
        api.get<any[]>(`/sales?pharmacy_id=${pharmacyId}&limit=50000`).catch(() => []),
        api.get<any[]>(`/medicines?pharmacy_id=${pharmacyId}&limit=50000`).catch(() => []),
        api.get<any[]>(`/users?pharmacy_id=${pharmacyId}&limit=500`).catch(() => []),
      ]);

      const now = new Date();
      const salesFiltered = (allSales ?? []).filter((s) => {
        const d = new Date(s.created_at);
        if (period === "daily") return d.toDateString() === now.toDateString();
        if (period === "monthly") return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
        return d.getFullYear() === now.getFullYear();
      });

      const branchStats: BranchStat[] = (branches ?? []).map((b: any) => {
        const bSales = salesFiltered.filter((s: any) => s.branch_id === b.id);
        const bMeds = (allMeds ?? []).filter((m: any) => m.branch_id === b.id);
        const bStaff = (allUsers ?? []).filter((u: any) => u.branch_id === b.id);
        return {
          id: b.id,
          name: b.name,
          phone: b.phone,
          address: b.address,
          is_active: b.is_active,
          stir: b.stir,
          revenue: bSales.reduce((s: number, sale: any) => s + Number(sale.total_amount || 0), 0),
          salesCount: bSales.length,
          medicineCount: bMeds.length,
          staffCount: bStaff.length,
        };
      });

      setStats(branchStats.sort((a, b) => b.revenue - a.revenue));
    } finally {
      setLoading(false);
    }
  };

  const totalRevenue = stats.reduce((s, b) => s + b.revenue, 0);
  const totalSales = stats.reduce((s, b) => s + b.salesCount, 0);
  const totalMeds = stats.reduce((s, b) => s + b.medicineCount, 0);
  const totalStaff = stats.reduce((s, b) => s + b.staffCount, 0);

  const periodLabel = period === "daily" ? "Bugun" : period === "monthly" ? "Bu oy" : "Bu yil";

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">Filial hisoboti</h1>
          <p className="text-sm text-muted-foreground">Barcha filiallar qiyosiy tahlili</p>
        </div>
        <Select value={period} onValueChange={(v) => setPeriod(v as typeof period)}>
          <SelectTrigger className="w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="daily">Bugun</SelectItem>
            <SelectItem value="monthly">Bu oy</SelectItem>
            <SelectItem value="yearly">Bu yil</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Umumiy ko'rsatkichlar */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <TrendingUp className="w-8 h-8 text-green-500" />
              <div>
                <p className="text-xs text-muted-foreground">{periodLabel} tushuv</p>
                <p className="text-lg font-bold">{fmtMoney(totalRevenue)}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <ShoppingCart className="w-8 h-8 text-blue-500" />
              <div>
                <p className="text-xs text-muted-foreground">{periodLabel} sotuvlar</p>
                <p className="text-lg font-bold">{totalSales}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <Package className="w-8 h-8 text-orange-500" />
              <div>
                <p className="text-xs text-muted-foreground">Jami dorilar</p>
                <p className="text-lg font-bold">{totalMeds}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <Users className="w-8 h-8 text-purple-500" />
              <div>
                <p className="text-xs text-muted-foreground">Jami xodimlar</p>
                <p className="text-lg font-bold">{totalStaff}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {loading ? (
        <div className="text-center py-12 text-muted-foreground">Yuklanmoqda...</div>
      ) : stats.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            <GitBranch className="w-12 h-12 mx-auto mb-3 opacity-30" />
            <p>Hech qanday filial topilmadi</p>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Grafik */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{periodLabel} tushuv — filiallarga ko'ra</CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={stats} layout="vertical" margin={{ left: 10, right: 20, top: 5, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" tickFormatter={(v) => fmtMoney(v)} tick={{ fontSize: 11 }} />
                  <YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 12 }} />
                  <Tooltip formatter={(v: number) => fmtMoney(v)} />
                  <Bar dataKey="revenue" radius={[0, 4, 4, 0]}>
                    {stats.map((_, i) => (
                      <Cell key={i} fill={COLORS[i % COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* Jadval */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Filiallar tafsiloti</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>#</TableHead>
                    <TableHead>Filial nomi</TableHead>
                    <TableHead>STIR</TableHead>
                    <TableHead>Holat</TableHead>
                    <TableHead className="text-right">{periodLabel} tushuv</TableHead>
                    <TableHead className="text-right">Sotuvlar</TableHead>
                    <TableHead className="text-right">Dorilar</TableHead>
                    <TableHead className="text-right">Xodimlar</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {stats.map((b, i) => (
                    <TableRow key={b.id}>
                      <TableCell className="text-muted-foreground">{i + 1}</TableCell>
                      <TableCell>
                        <div className="font-medium">{b.name}</div>
                        {b.address && <div className="text-xs text-muted-foreground">{b.address}</div>}
                      </TableCell>
                      <TableCell className="font-mono text-sm">{b.stir ?? "—"}</TableCell>
                      <TableCell>
                        <Badge variant={b.is_active ? "default" : "secondary"}>
                          {b.is_active ? "Faol" : "Nofaol"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right font-semibold text-green-600">
                        {fmtMoney(b.revenue)}
                      </TableCell>
                      <TableCell className="text-right">{b.salesCount}</TableCell>
                      <TableCell className="text-right">{b.medicineCount}</TableCell>
                      <TableCell className="text-right">{b.staffCount}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
};

export default BranchReports;

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { fmtMoney } from "@/lib/utils";
import {
  Building2, Factory, Users, CreditCard, TrendingUp,
  ShieldOff, AlertTriangle, ShoppingCart, Download,
  Loader2,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Legend, PieChart, Pie, Cell,
} from "recharts";
import * as XLSX from "xlsx";

const PIE_COLORS = [
  "hsl(var(--primary))",
  "hsl(142 76% 36%)",
  "hsl(38 92% 50%)",
  "hsl(262 83% 58%)",
];

interface DashStats {
  pharmacies: { total: number; active: number; blocked: number };
  factories: { total: number; active: number; blocked: number };
  payments: {
    pharmacy: { total: number; month: number; year: number };
    factory: { total: number; month: number; year: number };
  };
  order_revenue: { total: number; month: number; year: number };
  marketplace_commission: {
    current_percent: number;
    today: number;
    month: number;
    year: number;
    total: number;
  };
  expiring_subscriptions: { pharmacies: number; factories: number };
  monthly_chart: { label: string; total: number; pharmacy: number; factory: number }[];
}

const Stat = ({
  title, value, sub, icon: Icon, color = "text-foreground", badge,
}: {
  title: string;
  value: string | number;
  sub?: string;
  icon: React.ComponentType<{ className?: string }>;
  color?: string;
  badge?: { label: string; variant: "default" | "destructive" | "secondary" | "outline" };
}) => (
  <Card>
    <CardContent className="pt-5 pb-4">
      <div className="flex items-start justify-between gap-2">
        <div className="space-y-1 min-w-0">
          <p className="text-xs text-muted-foreground font-medium">{title}</p>
          <p className={`text-2xl font-bold ${color} truncate`}>{value}</p>
          {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
        </div>
        <div className="flex flex-col items-end gap-1.5">
          <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
            <Icon className="w-4 h-4 text-primary" />
          </div>
          {badge && <Badge variant={badge.variant} className="text-[10px] px-1.5 py-0">{badge.label}</Badge>}
        </div>
      </div>
    </CardContent>
  </Card>
);

const OwnerDashboard = () => {
  const [data, setData] = useState<DashStats | null>(null);
  const [users, setUsers] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const [dash, usersArr] = await Promise.all([
          api.get<DashStats>("/reports/dashboard/owner"),
          api.get<any[]>("/users?limit=1000"),
        ]);
        setData(dash);
        setUsers((usersArr ?? []).length);
      } catch (error) {
        console.error("Dashboard yuklashda xatolik:", error);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const commMonth = data?.marketplace_commission?.month ?? 0;
  const commYear  = data?.marketplace_commission?.year  ?? 0;
  const commTotal = data?.marketplace_commission?.total ?? 0;

  const totalRevMonth =
    (data?.payments?.pharmacy?.month ?? 0) +
    (data?.payments?.factory?.month ?? 0) +
    commMonth;

  const totalRevYear =
    (data?.payments?.pharmacy?.year ?? 0) +
    (data?.payments?.factory?.year ?? 0) +
    commYear;

  const totalRevAll =
    (data?.payments?.pharmacy?.total ?? 0) +
    (data?.payments?.factory?.total ?? 0) +
    commTotal;

  const exportToExcel = () => {
    if (!data) return;
    const wb = XLSX.utils.book_new();

    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
      { Ko_rsatkich: "Jami dorixonalar",          Qiymat: data.pharmacies.total },
      { Ko_rsatkich: "Faol dorixonalar",           Qiymat: data.pharmacies.active },
      { Ko_rsatkich: "Bloklangan dorixonalar",     Qiymat: data.pharmacies.blocked },
      { Ko_rsatkich: "Jami zavodlar",              Qiymat: data.factories.total },
      { Ko_rsatkich: "Faol zavodlar",              Qiymat: data.factories.active },
      { Ko_rsatkich: "Bloklangan zavodlar",        Qiymat: data.factories.blocked },
      { Ko_rsatkich: "Dorixona obuna (jami)",      Qiymat: data.payments?.pharmacy?.total ?? 0 },
      { Ko_rsatkich: "Dorixona obuna (bu oy)",     Qiymat: data.payments?.pharmacy?.month ?? 0 },
      { Ko_rsatkich: "Zavod obuna (jami)",         Qiymat: data.payments?.factory?.total ?? 0 },
      { Ko_rsatkich: "Zavod obuna (bu oy)",        Qiymat: data.payments?.factory?.month ?? 0 },
      { Ko_rsatkich: "Jami obuna daromadi",        Qiymat: totalRevAll },
      { Ko_rsatkich: "Marketplace komissiya (bu oy)",  Qiymat: data.marketplace_commission?.month ?? 0 },
      { Ko_rsatkich: "Marketplace komissiya (bu yil)", Qiymat: data.marketplace_commission?.year  ?? 0 },
      { Ko_rsatkich: "Marketplace komissiya (jami)",   Qiymat: data.marketplace_commission?.total ?? 0 },
      { Ko_rsatkich: "Marketplace aylanmasi (jami)",   Qiymat: data.order_revenue?.total ?? 0 },
    ]), "Statistika");

    if (data.monthly_chart.length > 0) {
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(
        data.monthly_chart.map((r) => ({
          Oy: r.label,
          "Jami (so'm)": r.total,
          "Dorixona (so'm)": r.pharmacy,
          "Zavod (so'm)": r.factory,
        }))
      ), "Oylik");
    }

    XLSX.writeFile(wb, `Dashboard_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const pieData = data
    ? [
        { name: "Dorixona obuna",      value: data.payments?.pharmacy?.total ?? 0 },
        { name: "Zavod obuna",         value: data.payments?.factory?.total ?? 0 },
        { name: "Marketplace komissiya", value: commTotal },
      ].filter((d) => d.value > 0)
    : [];

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="page-header flex items-center justify-between">
        <div>
          <h1 className="page-title">Owner Dashboard</h1>
          <p className="page-description">Tizim bo'yicha umumiy statistika</p>
        </div>
        <Button onClick={exportToExcel} variant="outline" size="sm" className="gap-2">
          <Download className="w-4 h-4" /> Excel
        </Button>
      </div>

      {loading && (
        <div className="flex items-center justify-center p-12">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
          <span className="ml-2 text-muted-foreground">Statistikalar yangilanmoqda...</span>
        </div>
      )}

      {!loading && (
        <>
      {/* Expiry alerts */}
      {data && (data.expiring_subscriptions.pharmacies > 0 || data.expiring_subscriptions.factories > 0) && (
        <div className="flex flex-wrap gap-3">
          {data.expiring_subscriptions.pharmacies > 0 && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-orange-50 border border-orange-200 text-sm text-orange-800">
              <AlertTriangle className="w-4 h-4 text-orange-500 flex-shrink-0" />
              <span><strong>{data.expiring_subscriptions.pharmacies} ta</strong> dorixona obunasi 7 kunda tugaydi</span>
            </div>
          )}
          {data.expiring_subscriptions.factories > 0 && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-orange-50 border border-orange-200 text-sm text-orange-800">
              <AlertTriangle className="w-4 h-4 text-orange-500 flex-shrink-0" />
              <span><strong>{data.expiring_subscriptions.factories} ta</strong> zavod obunasi 7 kunda tugaydi</span>
            </div>
          )}
        </div>
      )}

      {/* Stat cards row 1: counts */}
      <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Stat
          title="Dorixonalar"
          value={data?.pharmacies.total ?? "—"}
          sub={`${data?.pharmacies.active ?? 0} faol · ${data?.pharmacies.blocked ?? 0} bloklangan`}
          icon={Building2}
          badge={data?.pharmacies.blocked ? { label: `${data.pharmacies.blocked} blocked`, variant: "destructive" } : undefined}
        />
        <Stat
          title="Zavodlar / Distribyutorlar"
          value={data?.factories.total ?? "—"}
          sub={`${data?.factories.active ?? 0} faol · ${data?.factories.blocked ?? 0} bloklangan`}
          icon={Factory}
          badge={data?.factories.blocked ? { label: `${data.factories.blocked} blocked`, variant: "destructive" } : undefined}
        />
        <Stat
          title="Foydalanuvchilar"
          value={users || "—"}
          icon={Users}
        />
        <Stat
          title="Jami daromad"
          value={data ? `${fmtMoney(totalRevAll)} so'm` : "—"}
          sub={`Bu oy: ${fmtMoney(totalRevMonth)} so'm`}
          icon={CreditCard}
          color="text-primary"
        />
      </div>

      {/* Stat cards row 2: revenue breakdown */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Stat
          title="Dorixona obuna daromadi"
          value={data ? `${fmtMoney(data?.payments?.pharmacy?.total ?? 0)} so'm` : "—"}
          sub={`Bu oy: ${fmtMoney(data?.payments?.pharmacy?.month ?? 0)} so'm`}
          icon={Building2}
        />
        <Stat
          title="Zavod obuna daromadi"
          value={data ? `${fmtMoney(data?.payments?.factory?.total ?? 0)} so'm` : "—"}
          sub={`Bu oy: ${fmtMoney(data?.payments?.factory?.month ?? 0)} so'm`}
          icon={Factory}
        />
        <Stat
          title={`Marketplace komissiyasi (${data?.marketplace_commission?.current_percent ?? 1}%)`}
          value={data ? `${fmtMoney(commTotal)} so'm` : "—"}
          sub={`Bu oy: ${fmtMoney(commMonth)} so'm · Bu yil: ${fmtMoney(commYear)} so'm`}
          icon={ShoppingCart}
          color="text-violet-600"
        />
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Monthly revenue stacked bar */}
        <Card>
          <CardHeader>
            <CardTitle className="font-display text-base flex items-center gap-2">
              <TrendingUp className="w-4 h-4" /> Oylik obuna daromadi
            </CardTitle>
          </CardHeader>
          <CardContent>
            {!data || data.monthly_chart.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-10">Ma'lumot yo'q</p>
            ) : (
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={data.monthly_chart} barCategoryGap="30%">
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="label" stroke="hsl(var(--muted-foreground))" fontSize={10} angle={-30} textAnchor="end" height={55} />
                  <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} tickFormatter={(v) => `${(v / 1_000_000).toFixed(1)}M`} />
                  <Tooltip
                    contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "8px", fontSize: "12px" }}
                    formatter={(v: number) => [`${v.toLocaleString()} so'm`]}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="pharmacy" name="Dorixona" stackId="a" fill="hsl(var(--primary))" radius={[0, 0, 0, 0]} />
                  <Bar dataKey="factory" name="Zavod" stackId="a" fill="hsl(142 76% 36%)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Revenue pie chart */}
        <Card>
          <CardHeader>
            <CardTitle className="font-display text-base flex items-center gap-2">
              <CreditCard className="w-4 h-4" /> Daromad taqsimoti (jami)
            </CardTitle>
          </CardHeader>
          <CardContent>
            {pieData.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-10">Ma'lumot yo'q</p>
            ) : (
              <ResponsiveContainer width="100%" height={280}>
                <PieChart>
                  <Pie
                    data={pieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={100}
                    label={({ name, percent }) => `${name} (${(percent * 100).toFixed(0)}%)`}
                    fontSize={11}
                  >
                    {pieData.map((_, i) => (
                      <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "8px", fontSize: "12px" }}
                    formatter={(v: number) => [`${v.toLocaleString()} so'm`]}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Summary table */}
      <Card>
        <CardHeader>
          <CardTitle className="font-display text-base">Daromad xulosasi</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/30">
                  <th className="text-left px-4 py-3 font-medium text-muted-foreground">Manba</th>
                  <th className="text-right px-4 py-3 font-medium text-muted-foreground">Bu oy</th>
                  <th className="text-right px-4 py-3 font-medium text-muted-foreground">Bu yil</th>
                  <th className="text-right px-4 py-3 font-medium text-muted-foreground">Jami</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                <tr className="hover:bg-muted/20">
                  <td className="px-4 py-3 flex items-center gap-2"><Building2 className="w-4 h-4 text-primary" /> Dorixona obuna</td>
                  <td className="px-4 py-3 text-right font-medium">{fmtMoney(data?.payments?.pharmacy?.month ?? 0)} so'm</td>
                  <td className="px-4 py-3 text-right">{fmtMoney(data?.payments?.pharmacy?.year ?? 0)} so'm</td>
                  <td className="px-4 py-3 text-right font-semibold">{fmtMoney(data?.payments?.pharmacy?.total ?? 0)} so'm</td>
                </tr>
                <tr className="hover:bg-muted/20">
                  <td className="px-4 py-3 flex items-center gap-2"><Factory className="w-4 h-4 text-green-600" /> Zavod obuna</td>
                  <td className="px-4 py-3 text-right font-medium">{fmtMoney(data?.payments?.factory?.month ?? 0)} so'm</td>
                  <td className="px-4 py-3 text-right">{fmtMoney(data?.payments?.factory?.year ?? 0)} so'm</td>
                  <td className="px-4 py-3 text-right font-semibold">{fmtMoney(data?.payments?.factory?.total ?? 0)} so'm</td>
                </tr>
                <tr className="hover:bg-muted/20">
                  <td className="px-4 py-3 flex items-center gap-2">
                    <ShoppingCart className="w-4 h-4 text-violet-500" />
                    Marketplace komissiya ({data?.marketplace_commission?.current_percent ?? 1}%)
                  </td>
                  <td className="px-4 py-3 text-right font-medium">{fmtMoney(commMonth)} so'm</td>
                  <td className="px-4 py-3 text-right">{fmtMoney(commYear)} so'm</td>
                  <td className="px-4 py-3 text-right font-semibold">{fmtMoney(commTotal)} so'm</td>
                </tr>
                <tr className="hover:bg-muted/20 text-muted-foreground text-xs italic">
                  <td className="px-4 py-3 flex items-center gap-2">
                    <ShoppingCart className="w-3.5 h-3.5 text-orange-400" />
                    Marketplace aylanmasi (ma'lumot uchun)
                  </td>
                  <td className="px-4 py-3 text-right">{fmtMoney(data?.order_revenue?.month ?? 0)} so'm</td>
                  <td className="px-4 py-3 text-right">{fmtMoney(data?.order_revenue?.year ?? 0)} so'm</td>
                  <td className="px-4 py-3 text-right">{fmtMoney(data?.order_revenue?.total ?? 0)} so'm</td>
                </tr>
                <tr className="bg-muted/30 font-semibold">
                  <td className="px-4 py-3">Jami daromad</td>
                  <td className="px-4 py-3 text-right text-primary">{fmtMoney(totalRevMonth)} so'm</td>
                  <td className="px-4 py-3 text-right text-primary">{fmtMoney(totalRevYear)} so'm</td>
                  <td className="px-4 py-3 text-right text-primary">{fmtMoney(totalRevAll)} so'm</td>
                </tr>
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Entity summary cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Building2 className="w-4 h-4" /> Dorixonalar holati
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Jami</span>
              <span className="font-semibold">{data?.pharmacies.total ?? 0}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Faol</span>
              <span className="font-semibold text-green-600">{data?.pharmacies.active ?? 0}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground flex items-center gap-1"><ShieldOff className="w-3 h-3" /> Bloklangan</span>
              <span className={`font-semibold ${(data?.pharmacies.blocked ?? 0) > 0 ? "text-destructive" : ""}`}>
                {data?.pharmacies.blocked ?? 0}
              </span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Factory className="w-4 h-4" /> Zavodlar / Distribyutorlar holati
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Jami</span>
              <span className="font-semibold">{data?.factories.total ?? 0}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Faol</span>
              <span className="font-semibold text-green-600">{data?.factories.active ?? 0}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground flex items-center gap-1"><ShieldOff className="w-3 h-3" /> Bloklangan</span>
              <span className={`font-semibold ${(data?.factories.blocked ?? 0) > 0 ? "text-destructive" : ""}`}>
                {data?.factories.blocked ?? 0}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>
        </>
      )}
    </div>
  );
};

export default OwnerDashboard;

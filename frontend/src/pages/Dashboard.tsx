import { useEffect, useState, useRef } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import Marketplace from "@/pages/Marketplace";
import {
  Pill, ShoppingCart, TrendingUp, AlertTriangle,
  Banknote, BookOpen, Package, Store,
  Bell, BellDot, X
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, BarChart, Bar,
} from "recharts";
import { differenceInDays, parseISO, format } from "date-fns";
import { fmtPrice } from "@/lib/utils";

/* ── count-up animatsiyasi ──────────────────────────── */
function useCountUp(target: number, ms = 900) {
  const [val, setVal] = useState(0);
  const raf  = useRef(0);
  const t0   = useRef(0);
  const from = useRef(0);
  useEffect(() => {
    cancelAnimationFrame(raf.current);
    t0.current   = 0;
    from.current = val;
    const tick = (ts: number) => {
      if (!t0.current) t0.current = ts;
      const p = Math.min((ts - t0.current) / ms, 1);
      const e = 1 - Math.pow(1 - p, 3);
      setVal(Math.round(from.current + (target - from.current) * e));
      if (p < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);
  return val;
}

/* ── Yagona StatCard ──────────────────────────────── */
interface StatProps {
  label: string;
  value: number;
  suffix?: string;
  sub?: string;
  icon: React.ReactNode;
  color: string;
  delay?: number;
}
function StatCard({ label, value, suffix = "", sub, icon, color, delay = 0 }: StatProps) {
  const [show, setShow] = useState(false);
  useEffect(() => { const t = setTimeout(() => setShow(true), delay); return () => clearTimeout(t); }, [delay]);
  const v = useCountUp(show ? value : 0, 800);

  const fmt = (n: number) =>
    suffix === "so'm" ? fmtPrice(n) : n.toLocaleString("ru-RU");

  return (
    <div
      style={{
        opacity: show ? 1 : 0,
        transform: show ? "translateY(0)" : "translateY(10px)",
        transition: `opacity .35s ease ${delay}ms, transform .35s ease ${delay}ms`,
        borderLeftColor: color,
      }}
      className="rounded-xl border border-l-[3px] bg-card shadow-sm hover:shadow-md transition-shadow p-4 flex flex-col gap-2"
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground leading-tight">{label}</p>
        <div className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
          style={{ background: `${color}18`, color }}>
          {icon}
        </div>
      </div>
      <p className="text-lg font-bold tabular-nums leading-none">
        {fmt(v)}
        {suffix && <span className="text-xs font-normal text-muted-foreground ml-1">{suffix}</span>}
      </p>
      {sub && <p className="text-[11px] text-muted-foreground leading-tight">{sub}</p>}
    </div>
  );
}

/* ── Custom Tooltip ───────────────────────────────── */
function ChartTip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border bg-card/95 backdrop-blur shadow-lg p-3 text-xs min-w-[150px]">
      <p className="font-semibold text-muted-foreground mb-1.5">{label}</p>
      {payload.map((p: any) => (
        <div key={p.dataKey} className="flex justify-between gap-3 py-0.5">
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full" style={{ background: p.color }} />
            {p.name}
          </span>
          <span className="font-bold">
            {typeof p.value === "number" && p.name !== "Sotuvlar soni"
              ? `${fmtPrice(p.value)} so'm`
              : p.value}
          </span>
        </div>
      ))}
    </div>
  );
}

/* ── Main PharmacistDashboard ─────────────────────── */
const PharmacistDashboard = () => {
  const { user } = useAuth();

  const [dash, setDash] = useState<any>(null);
  const [recentSales, setRecentSales] = useState<any[]>([]);
  const [branchName, setBranchName] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [showNotifs, setShowNotifs] = useState(false);
  useEffect(() => {
    // Prefer branch scope when available, otherwise pharmacy scope
    const branchId = user?.branch_id;
    const pharmacyId = user?.pharmacy_id;
    if (!branchId && !pharmacyId) { setLoading(false); return; }

    const query = new URLSearchParams();
    const dashEndpoint = "/reports/dashboard/pharmacy";
    let salesEndpoint = "/sales?limit=7";
    if (branchId) {
      query.set("branch_id", branchId);
      salesEndpoint += `&branch_id=${branchId}`;
    } else if (pharmacyId) {
      query.set("pharmacy_id", pharmacyId);
      salesEndpoint += `&pharmacy_id=${pharmacyId}`;
    }
    query.set("limit", "5000");
    const q = `?${query.toString()}`;
    query.delete("limit");
    const qDash = query.toString() ? `?${query.toString()}` : "";

    (async () => {
      try {
        const [dashData, salesData] = await Promise.all([
          api.get<any>(`${dashEndpoint}${qDash}`),
          api.get<any[]>(salesEndpoint),
        ]);
        setDash(dashData);
        setRecentSales(salesData ?? []);

        // Yaroqlilik muddati xabarnomalarini tekshirish (15, 10, 5 kun qolganda)
        const medsRes = await api.get<any[]>(`/medicines${q}`);

        const today = new Date();

        const expiryNotifs = (medsRes ?? [])
          .filter(m => {
            if (!m.expire_date) return false;

            const expiryDate = parseISO(m.expire_date);
            const days = differenceInDays(expiryDate, today);

            // faqat kelajakdagi va kerakli kunlar
            return days > 0 && [15, 10, 5].includes(days);
          })
          .map(m => {
            const expiryDate = parseISO(m.expire_date);
            const days = differenceInDays(expiryDate, today);

            const location = branchId ? "Filialda" : "Dorixonada";

            return {
              id: `${m.id}-${days}`,
              msg: `Ogohlantirish: ${location} "${m.name}" dorisining yaroqlilik muddati tugashiga ${days} kun qoldi.`
            };
          });
        setNotifications(expiryNotifs);
      } catch { /* silent */ }
      finally { setLoading(false); }
    })();
  }, [user?.branch_id, user?.pharmacy_id]);

  useEffect(() => {
    if (!user?.branch_id) {
      setBranchName(null);
      return;
    }
    api.get<any>("/branches/my")
      .then((b) => setBranchName(b?.name ?? null))
      .catch(() => setBranchName(null));
  }, [user?.branch_id]);

  if (loading) return (
    <div className="flex items-center justify-center h-64 text-muted-foreground text-sm">
      Yuklanmoqda...
    </div>
  );

  const today  = dash?.today_sales  ?? { amount: 0, profit: 0, count: 0 };
  const month  = dash?.month_sales  ?? { amount: 0, profit: 0, count: 0 };
  const meds   = dash?.medicines    ?? { count: 0, total_stock: 0, inventory_cost_value: 0 };
  const weekly = (dash?.weekly_sales ?? []).map((d: any) => ({
    name: (() => {
      try { return format(parseISO(d.date), "dd MMM"); } catch { return d.date; }
    })(),
    daromad: Math.round(d.total),
    foyda: Math.round(d.profit ?? 0),
    sotuvlar: d.count,
  }));

  const warehouseKpis: StatProps[] = [
    {
      label: "Jami dorilar",
      value: meds.count,
      suffix: "tur",
      sub: `Ombor: ${Math.round(meds.total_stock ?? 0)} dona`,
      icon: <Pill className="w-3.5 h-3.5" />,
      color: "#a855f7",
      delay: 240,
    },
    {
      label: "Ombor qiymati",
      value: Math.round(meds.inventory_cost_value ?? 0),
      suffix: "so'm",
      sub: "Tan narx bo'yicha",
      icon: <Package className="w-3.5 h-3.5" />,
      color: "#6366f1",
      delay: 300,
    },
    {
      label: "Kam qoldiq",
      value: dash?.low_stock_count ?? 0,
      suffix: "ta",
      sub: "Min chegaradan past",
      icon: <AlertTriangle className="w-3.5 h-3.5" />,
      color: (dash?.low_stock_count ?? 0) > 0 ? "#ef4444" : "#22c55e",
      delay: 360,
    },
  ];

  const salesKpis: StatProps[] = [
    {
      label: "Bugungi daromad",
      value: Math.round(today.amount),
      suffix: "so'm",
      sub: `${today.count} ta sotuv`,
      icon: <Banknote className="w-3.5 h-3.5" />,
      color: "#3b82f6",
      delay: 0,
    },
    {
      label: "Bugungi sof foyda",
      value: Math.round(today.profit ?? 0),
      suffix: "so'm",
      sub: "Daromad − tan narx",
      icon: <TrendingUp className="w-3.5 h-3.5" />,
      color: (today.profit ?? 0) >= 0 ? "#22c55e" : "#ef4444",
      delay: 60,
    },
    {
      label: "Oylik daromad",
      value: Math.round(month.amount),
      suffix: "so'm",
      sub: `${month.count} ta sotuv`,
      icon: <Banknote className="w-3.5 h-3.5" />,
      color: "#0ea5e9",
      delay: 120,
    },
    {
      label: "Oylik sof foyda",
      value: Math.round(month.profit ?? 0),
      suffix: "so'm",
      sub: "Daromad − tan narx",
      icon: <TrendingUp className="w-3.5 h-3.5" />,
      color: (month.profit ?? 0) >= 0 ? "#22c55e" : "#ef4444",
      delay: 180,
    },
  ];

  const reportsKpis: StatProps[] = [
    {
      label: "Qarzdorlik",
      value: Math.round(dash?.total_debt ?? 0),
      suffix: "so'm",
      sub: "To'lanmagan qarzlar",
      icon: <BookOpen className="w-3.5 h-3.5" />,
      color: "#f97316",
      delay: 420,
    },
    {
      label: "Kutilayotgan",
      value: dash?.pending_orders ?? 0,
      suffix: "ta",
      sub: "Marketplace buyurtma",
      icon: <ShoppingCart className="w-3.5 h-3.5" />,
      color: "#14b8a6",
      delay: 480,
    },
  ];

  const isBranchUser = !!user?.branch_id;

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="page-title">{isBranchUser ? "Filial boshqaruvi" : "Dashboard"}</h1>
          <p className="page-description">
            {new Date().toLocaleDateString("uz-UZ", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}
          </p>
        </div>

        {/* Xabarnomalar Icon va Oynasi */}
        <div className="relative">
          <button 
            onClick={() => setShowNotifs(!showNotifs)}
            className="p-2 rounded-full hover:bg-muted transition-colors relative"
          >
            {notifications.length > 0 ? (
              <BellDot className="w-6 h-6 text-primary animate-pulse" />
            ) : (
              <Bell className="w-6 h-6 text-muted-foreground" />
            )}
          </button>

          {showNotifs && (
            <div className="absolute right-0 mt-2 w-80 max-h-96 overflow-y-auto bg-card border rounded-xl shadow-xl z-50 animate-in fade-in zoom-in duration-200">
              <div className="p-3 border-b flex items-center justify-between sticky top-0 bg-card z-10">
                <span className="font-bold text-sm">Xabarnomalar ({notifications.length})</span>
                <button onClick={() => setShowNotifs(false)}><X className="w-4 h-4 text-muted-foreground" /></button>
              </div>
              <div className="divide-y">
                {notifications.length === 0 ? (
                  <p className="p-4 text-center text-sm text-muted-foreground">Yangi xabarlar yo'q</p>
                ) : (
                  notifications.map(n => (
                    <div key={n.id} className="p-3 flex items-start gap-3 bg-primary/5 hover:bg-primary/10 transition-colors">
                      <AlertTriangle className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                      <p className="text-xs leading-relaxed">{n.msg}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Filial banneri */}
      {isBranchUser && branchName && (
        <div className="flex items-center gap-4 rounded-2xl border-2 border-primary/20 bg-primary/5 px-5 py-4">
          <div className="w-10 h-10 rounded-xl bg-primary/15 flex items-center justify-center flex-shrink-0">
            <TrendingUp className="w-5 h-5 text-primary" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-primary/70">Joriy filial</p>
            <p className="text-lg font-bold leading-tight">{branchName}</p>
          </div>
          <div className="ml-auto text-right">
            <p className="text-xs text-muted-foreground">Faqat shu filial ma'lumotlari</p>
            <p className="text-xs font-medium text-primary">Izolyatsiyalangan rejim</p>
          </div>
        </div>
      )}

          {/* KPI grid — hammasi bir xil StatCard */}
          <div className="space-y-3">
            {/* Bugungi + Oy: 4 ta karta 2x2 */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {salesKpis.map((k) => <StatCard key={k.label} {...k} />)}
            </div>
            {/* Ombor + moliya: 5 ta karta */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {warehouseKpis.map((k) => <StatCard key={k.label} {...k} />)}
              {reportsKpis.map((k) => <StatCard key={k.label} {...k} />)}
            </div>
          </div>

      {/* Grafik + So'nggi sotuvlar */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* Haftalik sotuv grafigi */}
        <Card className="lg:col-span-2">
          <CardHeader className="pb-1">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-semibold">So'nggi 7 kunlik sotuvlar</CardTitle>
              <div className="flex items-center gap-4 text-[11px] text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <span className="w-5 h-0.5 rounded-full bg-blue-500 inline-block" /> Daromad
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-5 h-0.5 rounded-full bg-green-500 inline-block" /> Sof foyda
                </span>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {weekly.length === 0 ? (
              <div className="h-60 flex items-center justify-center text-muted-foreground text-sm">
                Ma'lumot yo'q
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={weekly} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="gRev" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#3b82f6" stopOpacity={0.9} />
                      <stop offset="100%" stopColor="#3b82f6" stopOpacity={0.55} />
                    </linearGradient>
                    <linearGradient id="gProfit" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#22c55e" stopOpacity={0.9} />
                      <stop offset="100%" stopColor="#22c55e" stopOpacity={0.55} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                  <XAxis dataKey="name" fontSize={11} tickLine={false} axisLine={false}
                    stroke="hsl(var(--muted-foreground))" tick={{ dy: 5 }} />
                  <YAxis fontSize={10} tickLine={false} axisLine={false} width={48}
                    stroke="hsl(var(--muted-foreground))"
                    tickFormatter={(v) => v >= 1_000_000 ? `${(v/1_000_000).toFixed(1)}M` : v >= 1_000 ? `${(v/1_000).toFixed(0)}K` : String(v)} />
                  <Tooltip content={<ChartTip />} />
                  <Bar dataKey="daromad" name="Daromad" fill="url(#gRev)" radius={[5, 5, 0, 0]} maxBarSize={32} />
                  <Bar dataKey="foyda" name="Sof foyda" fill="url(#gProfit)" radius={[5, 5, 0, 0]} maxBarSize={32} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* So'nggi sotuvlar */}
        <Card>
          <CardHeader className="pb-1">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-semibold">So'nggi sotuvlar</CardTitle>
              <ShoppingCart className="w-4 h-4 text-muted-foreground" />
            </div>
          </CardHeader>
          <CardContent>
            {recentSales.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-10">Hali sotuvlar yo'q</p>
            ) : (
              <div className="space-y-2">
                {recentSales.map((sale) => {
                  const method = sale.payment_method;
                  const color = method === "naqd" ? "#22c55e" : method === "karta" ? "#3b82f6" : "#f97316";
                  const label = method === "naqd" ? "Naqd" : method === "karta" ? "Karta" : "Qarz";
                  return (
                    <div key={sale.id}
                      className="flex items-center justify-between py-2.5 border-b border-border/60 last:border-0">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium truncate">{sale.sale_number}</p>
                        <p className="text-xs text-muted-foreground truncate">
                          {sale.customer_name || "Anonim"}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-1 ml-2">
                        <p className="text-sm font-bold tabular-nums">
                          {fmtPrice(Number(sale.total_amount))}
                          <span className="text-xs font-normal text-muted-foreground ml-0.5">so'm</span>
                        </p>
                        <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4"
                          style={{ color, borderColor: `${color}55` }}>
                          {label}
                        </Badge>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Haftalik trend (area) */}
      {weekly.length > 0 && (
        <Card>
          <CardHeader className="pb-1">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-semibold">Haftalik daromad va foyda trendi</CardTitle>
              <div className="flex items-center gap-4 text-[11px] text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <span className="w-5 h-0.5 rounded-full bg-blue-500 inline-block" /> Daromad
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-5 h-0.5 rounded-full bg-green-500 inline-block" /> Sof foyda
                </span>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={160}>
              <AreaChart data={weekly} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="aRev" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#3b82f6" stopOpacity={0.25} />
                    <stop offset="100%" stopColor="#3b82f6" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="aProfit" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#22c55e" stopOpacity={0.25} />
                    <stop offset="100%" stopColor="#22c55e" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis dataKey="name" fontSize={10} tickLine={false} axisLine={false}
                  stroke="hsl(var(--muted-foreground))" />
                <YAxis fontSize={9} tickLine={false} axisLine={false} width={44}
                  stroke="hsl(var(--muted-foreground))"
                  tickFormatter={(v) => v >= 1_000_000 ? `${(v/1_000_000).toFixed(1)}M` : v >= 1_000 ? `${(v/1_000).toFixed(0)}K` : String(v)} />
                <Tooltip content={<ChartTip />} />
                <Area type="monotone" dataKey="daromad" name="Daromad"
                  stroke="#3b82f6" strokeWidth={2} fill="url(#aRev)"
                  dot={false} activeDot={{ r: 4, fill: "#3b82f6", strokeWidth: 0 }} />
                <Area type="monotone" dataKey="foyda" name="Sof foyda"
                  stroke="#22c55e" strokeWidth={2} fill="url(#aProfit)"
                  dot={false} activeDot={{ r: 4, fill: "#22c55e", strokeWidth: 0 }} />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}

      {/* ── Marketplace bo'limi (faqat dorixona admini) ── */}
      {!isBranchUser && (
        <div>
          <div className="flex items-center gap-3 mb-5 pb-3 border-b border-border">
            <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center">
              <Store className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h2 className="text-base font-bold leading-tight">Marketplace</h2>
              <p className="text-xs text-muted-foreground">
                Zavodlardan to'g'ridan-to'g'ri buyurtma bering
              </p>
            </div>
          </div>
          <Marketplace embedded />
        </div>
      )}
    </div>
  );
};

const Dashboard = () => <PharmacistDashboard />;

export default Dashboard;

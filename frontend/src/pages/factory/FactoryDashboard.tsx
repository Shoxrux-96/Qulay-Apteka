import { useEffect, useState, useRef } from "react";
import { fmtPrice } from "@/lib/utils";
import { api } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import {
  Package, ClipboardList, TrendingUp, DollarSign,
  CheckCircle, Clock, Factory, ShoppingBag,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, BarChart, Bar,
} from "recharts";

/* ── count-up ─────────────────────────────── */
function useCountUp(target: number, ms = 900) {
  const [val, setVal] = useState(0);
  const raf = useRef(0); const t0 = useRef(0); const from = useRef(0);
  useEffect(() => {
    cancelAnimationFrame(raf.current);
    t0.current = 0; from.current = val;
    const tick = (ts: number) => {
      if (!t0.current) t0.current = ts;
      const p = Math.min((ts - t0.current) / ms, 1);
      setVal(Math.round(from.current + (target - from.current) * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);
  return val;
}

/* ── KPI card ─────────────────────────────── */
function KpiCard({ label, value, suffix = "", sub, icon, color, delay = 0 }: {
  label: string; value: number; suffix?: string; sub?: string;
  icon: React.ReactNode; color: string; delay?: number;
}) {
  const [show, setShow] = useState(false);
  useEffect(() => { const t = setTimeout(() => setShow(true), delay); return () => clearTimeout(t); }, [delay]);
  const v = useCountUp(show ? value : 0);
  return (
    <div style={{
      opacity: show ? 1 : 0, transform: show ? "translateY(0)" : "translateY(16px)",
      transition: `opacity .4s ease ${delay}ms, transform .4s ease ${delay}ms`,
    }} className="rounded-2xl border bg-card shadow-sm hover:shadow-md transition-shadow overflow-hidden">
      <div className="h-[3px]" style={{ background: `linear-gradient(90deg,${color},${color}80)` }} />
      <div className="p-5">
        <div className="flex items-center justify-between mb-4">
          <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">{label}</p>
          <div className="w-9 h-9 rounded-xl flex items-center justify-center"
            style={{ background: `${color}18`, color }}>{icon}</div>
        </div>
        <p className="text-2xl font-extrabold tabular-nums leading-none">
          {suffix === "so'm" ? fmtPrice(v) : v.toLocaleString("ru-RU")}
          {suffix && <span className="text-sm font-normal text-muted-foreground ml-1">{suffix}</span>}
        </p>
        {sub && <p className="text-xs text-muted-foreground mt-1">{sub}</p>}
      </div>
    </div>
  );
}

/* ── Tooltip ──────────────────────────────── */
function ChartTip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border bg-card/95 shadow-lg p-3 text-xs min-w-[160px]">
      <p className="font-semibold text-muted-foreground mb-1.5">{label}</p>
      {payload.map((p: any) => (
        <div key={p.dataKey} className="flex justify-between gap-3 py-0.5">
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full" style={{ background: p.color }} />{p.name}
          </span>
          <span className="font-bold">
            {p.name === "Buyurtmalar" ? `${p.value} ta` : `${fmtPrice(p.value)} so'm`}
          </span>
        </div>
      ))}
    </div>
  );
}

/* ── Main ─────────────────────────────────── */
const FactoryDashboard = () => {
  const { user } = useAuth();
  const [dash, setDash]       = useState<any>(null);
  const [chart, setChart]     = useState<any[]>([]);
  const [orders, setOrders]   = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [noFactory, setNoFactory] = useState(false);

  useEffect(() => {
    if (!user) return;
    const fid = user.factory_id;
    if (!fid) { setNoFactory(true); setLoading(false); return; }

    (async () => {
      try {
        const [dashData, chartData, ordersData] = await Promise.all([
          api.get<any>(`/reports/dashboard/factory?factory_id=${fid}`),
          api.get<any>(`/reports/factory/chart?period=monthly&factory_id=${fid}`),
          api.get<any[]>(`/orders?factory_id=${fid}&limit=7`).catch(() => []),
        ]);
        setDash(dashData);
        setChart(chartData?.chart ?? []);
        setOrders(ordersData ?? []);
      } catch { /* silent */ }
      finally { setLoading(false); }
    })();
  }, [user?.factory_id]);

  if (loading) return (
    <div className="flex items-center justify-center h-64 text-muted-foreground text-sm">Yuklanmoqda...</div>
  );
  if (noFactory) return (
    <div className="flex flex-col items-center justify-center h-64 gap-3">
      <Factory className="w-12 h-12 text-muted-foreground/40" />
      <p className="text-muted-foreground text-sm">Zavod hisobi bog'lanmagan.</p>
    </div>
  );

  const d = dash ?? {};
  const rev = d.revenue ?? {};

  const kpis = [
    { label: "Bugungi daromad",    value: rev.today ?? 0,              suffix: "so'm", sub: "Yetkazilgan buyurtmalar", icon: <DollarSign className="w-4 h-4" />,   color: "#22c55e", delay: 0 },
    { label: "Joriy oy daromad",   value: rev.month ?? 0,              suffix: "so'm", sub: "Oylik jamlangan",         icon: <TrendingUp className="w-4 h-4" />,    color: "#3b82f6", delay: 80 },
    { label: "Kutilayotgan",       value: d.pending_orders ?? 0,       suffix: "ta",   sub: "Yangi buyurtmalar",       icon: <Clock className="w-4 h-4" />,         color: "#f97316", delay: 160 },
    { label: "Tasdiqlangan",       value: d.confirmed_orders ?? 0,     suffix: "ta",   sub: "Jarayondagi buyurtmalar", icon: <CheckCircle className="w-4 h-4" />,   color: "#a855f7", delay: 240 },
    { label: "Jami buyurtmalar",   value: d.total_orders ?? 0,         suffix: "ta",   sub: "Barcha vaqt uchun",       icon: <ShoppingBag className="w-4 h-4" />,   color: "#14b8a6", delay: 320 },
    { label: "Marketplace mahsulot", value: d.products?.count ?? 0,    suffix: "tur",  sub: `Ombor: ${d.products?.total_available ?? 0} dona`, icon: <Package className="w-4 h-4" />, color: "#6366f1", delay: 400 },
  ];

  const STATUS_LABEL: Record<string, string> = {
    pending: "Kutilmoqda", confirmed: "Tasdiqlandi",
    shipped: "Jo'natildi", delivered: "Yetkazildi", cancelled: "Bekor",
  };
  const STATUS_COLOR: Record<string, string> = {
    pending: "#f97316", confirmed: "#3b82f6",
    shipped: "#a855f7", delivered: "#22c55e", cancelled: "#ef4444",
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="page-title">Marketplace Dashboard</h1>
        <p className="page-description">
          {new Date().toLocaleDateString("uz-UZ", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}
        </p>
      </div>

      {/* KPI */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-4">
        {kpis.map((c) => <KpiCard key={c.label} {...c} />)}
      </div>

      {/* Grafik + So'nggi buyurtmalar */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* Oylik daromad grafigi */}
        <Card className="lg:col-span-2">
          <CardHeader className="pb-1">
            <CardTitle className="text-sm font-semibold">Oylik marketplace daromadi</CardTitle>
          </CardHeader>
          <CardContent>
            {chart.length === 0 ? (
              <div className="h-56 flex items-center justify-center text-muted-foreground text-sm">Ma'lumot yo'q</div>
            ) : (
              <ResponsiveContainer width="100%" height={240}>
                <AreaChart data={chart} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="fRev" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#3b82f6" stopOpacity={0.3} />
                      <stop offset="100%" stopColor="#3b82f6" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                  <XAxis dataKey="label" fontSize={11} tickLine={false} axisLine={false}
                    stroke="hsl(var(--muted-foreground))" />
                  <YAxis fontSize={10} tickLine={false} axisLine={false} width={52}
                    stroke="hsl(var(--muted-foreground))"
                    tickFormatter={(v) => v >= 1_000_000 ? `${(v/1_000_000).toFixed(1)}M` : v >= 1_000 ? `${(v/1_000).toFixed(0)}K` : String(v)} />
                  <Tooltip content={<ChartTip />} />
                  <Area type="monotone" dataKey="revenue" name="Daromad"
                    stroke="#3b82f6" strokeWidth={2.5} fill="url(#fRev)"
                    dot={false} activeDot={{ r: 4, fill: "#3b82f6", strokeWidth: 0 }} />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* So'nggi buyurtmalar */}
        <Card>
          <CardHeader className="pb-1">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-semibold">So'nggi buyurtmalar</CardTitle>
              <ClipboardList className="w-4 h-4 text-muted-foreground" />
            </div>
          </CardHeader>
          <CardContent>
            {orders.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-10">Buyurtmalar yo'q</p>
            ) : (
              <div className="space-y-2">
                {orders.map((o) => {
                  const color = STATUS_COLOR[o.status] ?? "#94a3b8";
                  return (
                    <div key={o.id} className="flex items-center justify-between py-2.5 border-b border-border/60 last:border-0">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium truncate">{o.order_number}</p>
                        <p className="text-xs text-muted-foreground">
                          {new Date(o.created_at).toLocaleDateString("uz-UZ")}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-1 ml-2">
                        <p className="text-sm font-bold tabular-nums">
                          {fmtPrice(Number(o.total_amount))}
                          <span className="text-[10px] font-normal text-muted-foreground ml-0.5">so'm</span>
                        </p>
                        <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4"
                          style={{ color, borderColor: `${color}55` }}>
                          {STATUS_LABEL[o.status] ?? o.status}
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

      {/* Buyurtmalar soni (bar) */}
      {chart.length > 0 && (
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-sm font-semibold">Oylik buyurtmalar soni</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={150}>
              <BarChart data={chart} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis dataKey="label" fontSize={10} tickLine={false} axisLine={false}
                  stroke="hsl(var(--muted-foreground))" />
                <YAxis fontSize={9} tickLine={false} axisLine={false} width={28}
                  stroke="hsl(var(--muted-foreground))" allowDecimals={false} />
                <Tooltip content={<ChartTip />} />
                <Bar dataKey="orders" name="Buyurtmalar" fill="#a855f7" radius={[4, 4, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default FactoryDashboard;

import { useEffect, useState, useCallback, useRef } from "react";
import { api } from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/hooks/useAuth";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, PieChart, Pie, Cell,
  BarChart, Bar, RadialBarChart, RadialBar, ComposedChart, Line,
} from "recharts";
import {
  TrendingUp, TrendingDown, Banknote,
  CreditCard, AlertTriangle, Clock, DollarSign,
  CalendarDays, Calendar, CalendarRange, Download,
} from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import * as XLSX from "xlsx";

/* ══════════════════════════════════════════════════════
   RANGLAR
══════════════════════════════════════════════════════ */
const C_REVENUE = "#3b82f6";        // ko'k  — daromad
const C_PROFIT  = "#22c55e";        // yashil — sof foyda
const C_COST    = "#f97316";        // to'q sariq — xarajat
const PIE_COLORS = ["#22c55e","#3b82f6","#f97316","#a855f7","#ef4444","#14b8a6"];

type Period = "daily" | "monthly" | "yearly";
interface ChartPoint { label: string; revenue: number; cost: number; profit: number; sales_count: number }
interface Kpi        { revenue: number; profit: number }
interface ChartData  { chart: ChartPoint[]; kpi: { today: Kpi; month: Kpi; year: Kpi } }

const M = (n: number) =>
  n >= 1_000_000 ? `${(n/1_000_000).toFixed(1)}M`
  : n >= 1_000   ? `${(n/1_000).toFixed(0)}K`
  : String(n);

const fmt = (n: number) => n.toLocaleString("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/* ══════════════════════════════════════════════════════
   COUNT-UP hook
══════════════════════════════════════════════════════ */
function useCountUp(target: number, ms = 1000) {
  const [val, setVal]   = useState(0);
  const raf   = useRef(0);
  const t0    = useRef(0);
  const from  = useRef(0);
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

/* ══════════════════════════════════════════════════════
   KPI CARD
══════════════════════════════════════════════════════ */
interface KpiProps {
  title: string; subtitle: string;
  revenue: number; profit: number;
  accentColor: string; icon: React.ReactNode; delay?: number;
}
function KpiCard({ title, subtitle, revenue, profit, accentColor, icon, delay = 0 }: KpiProps) {
  const [show, setShow] = useState(false);
  useEffect(() => { const t = setTimeout(() => setShow(true), delay); return () => clearTimeout(t); }, [delay]);
  const r = useCountUp(show ? revenue : 0, 950);
  const p = useCountUp(show ? profit  : 0, 1100);
  const pos = profit >= 0;
  const pct = revenue > 0 ? Math.round((profit / revenue) * 100) : 0;

  return (
    <div style={{
      opacity: show ? 1 : 0,
      transform: show ? "translateY(0)" : "translateY(20px)",
      transition: `opacity .45s ease ${delay}ms, transform .45s ease ${delay}ms`,
    }}
      className="rounded-2xl border bg-card overflow-hidden shadow-sm hover:shadow-md transition-shadow"
    >
      {/* renkli tepa chiziq */}
      <div className="h-[3px]" style={{ background: `linear-gradient(90deg,${accentColor},${accentColor}88)` }} />

      <div className="p-5">
        {/* sarlavha */}
        <div className="flex items-center justify-between mb-5">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">{title}</p>
            <p className="text-[11px] text-muted-foreground/70 mt-0.5">{subtitle}</p>
          </div>
          <div className="w-10 h-10 rounded-xl flex items-center justify-center"
            style={{ background: `${accentColor}18`, color: accentColor }}>
            {icon}
          </div>
        </div>

        {/* daromad */}
        <div className="mb-4">
          <p className="text-[10px] text-muted-foreground mb-1 flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full inline-block" style={{ background: C_REVENUE }} />
            Daromad
          </p>
          <p className="text-[1.6rem] font-extrabold tabular-nums leading-none tracking-tight">
            {fmt(r)}
            <span className="text-xs font-normal text-muted-foreground ml-1.5">so'm</span>
          </p>
        </div>

        {/* ajratuvchi + foiz */}
        <div className="flex items-center gap-2 mb-3">
          <div className="flex-1 h-1.5 rounded-full bg-muted overflow-hidden">
            <div className="h-full rounded-full transition-all duration-1000"
              style={{ width: `${Math.min(Math.max(pct, 0), 100)}%`, background: C_PROFIT }} />
          </div>
          <span className="text-[10px] font-semibold" style={{ color: C_PROFIT }}>{pct}%</span>
        </div>

        {/* sof foyda */}
        <div className="flex items-center gap-2 rounded-xl p-2.5"
          style={{ background: pos ? "#22c55e12" : "#ef444412" }}>
          <div className="w-6 h-6 rounded-lg flex items-center justify-center"
            style={{ background: pos ? "#22c55e22" : "#ef444422" }}>
            {pos
              ? <TrendingUp className="w-3.5 h-3.5" style={{ color: C_PROFIT }} />
              : <TrendingDown className="w-3.5 h-3.5 text-red-500" />}
          </div>
          <div>
            <p className="text-[9px] text-muted-foreground leading-none">Sof foyda</p>
            <p className="text-sm font-bold tabular-nums mt-0.5"
              style={{ color: pos ? C_PROFIT : "#ef4444" }}>
              {pos ? "+" : ""}{fmt(p)} so'm
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════
   TOOLTIP
══════════════════════════════════════════════════════ */
function Tip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-2xl border bg-card/95 backdrop-blur shadow-xl p-3.5 text-sm min-w-[200px]">
      <p className="text-xs font-semibold text-muted-foreground mb-2.5">{label}</p>
      {payload.map((p: any) => (
        <div key={p.dataKey} className="flex justify-between items-center gap-4 py-0.5">
          <span className="flex items-center gap-1.5 text-xs">
            <span className="w-2 h-2 rounded-full" style={{ background: p.color }} />
            {p.name}
          </span>
          <span className="font-bold text-xs">{fmt(p.value)} so'm</span>
        </div>
      ))}
    </div>
  );
}

/* ══════════════════════════════════════════════════════
   MONTHLY CHART — ComposedChart (bar + line)
══════════════════════════════════════════════════════ */
function MonthlyChart({ data }: { data: ChartPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height={320}>
      <ComposedChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="barRev" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%"   stopColor={C_REVENUE} stopOpacity={0.9} />
            <stop offset="100%" stopColor={C_REVENUE} stopOpacity={0.5} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
        <XAxis dataKey="label" fontSize={11} tickLine={false} axisLine={false}
          stroke="hsl(var(--muted-foreground))" tick={{ dy: 6 }} />
        <YAxis fontSize={10} tickLine={false} axisLine={false} width={54}
          stroke="hsl(var(--muted-foreground))" tickFormatter={M} />
        <Tooltip content={<Tip />} />
        <Bar dataKey="revenue" name="Daromad" fill="url(#barRev)" radius={[6,6,0,0]} maxBarSize={48} />
        <Line type="monotone" dataKey="profit" name="Sof foyda"
          stroke={C_PROFIT} strokeWidth={2.5} dot={{ r: 4, fill: C_PROFIT, strokeWidth: 0 }}
          activeDot={{ r: 6, strokeWidth: 0 }} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

/* ══════════════════════════════════════════════════════
   YEARLY CHART — AreaChart ikki qatlam
══════════════════════════════════════════════════════ */
function YearlyChart({ data }: { data: ChartPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height={320}>
      <AreaChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="yRev" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%"   stopColor={C_REVENUE} stopOpacity={0.35} />
            <stop offset="100%" stopColor={C_REVENUE} stopOpacity={0.03} />
          </linearGradient>
          <linearGradient id="yPro" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%"   stopColor={C_PROFIT} stopOpacity={0.45} />
            <stop offset="100%" stopColor={C_PROFIT} stopOpacity={0.03} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
        <XAxis dataKey="label" fontSize={12} tickLine={false} axisLine={false}
          stroke="hsl(var(--muted-foreground))" />
        <YAxis fontSize={10} tickLine={false} axisLine={false} width={54}
          stroke="hsl(var(--muted-foreground))" tickFormatter={M} />
        <Tooltip content={<Tip />} />
        <Area type="monotone" dataKey="revenue" name="Daromad"
          stroke={C_REVENUE} strokeWidth={2.5} fill="url(#yRev)"
          dot={{ r: 5, fill: C_REVENUE, strokeWidth: 2, stroke: "#fff" }}
          activeDot={{ r: 7, strokeWidth: 0 }} />
        <Area type="monotone" dataKey="profit" name="Sof foyda"
          stroke={C_PROFIT} strokeWidth={2.5} fill="url(#yPro)"
          dot={{ r: 5, fill: C_PROFIT, strokeWidth: 2, stroke: "#fff" }}
          activeDot={{ r: 7, strokeWidth: 0 }} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

/* ══════════════════════════════════════════════════════
   DAILY CHART — Area to'lqin
══════════════════════════════════════════════════════ */
function DailyChart({ data }: { data: ChartPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height={300}>
      <AreaChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="dRev" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%"   stopColor={C_REVENUE} stopOpacity={0.25} />
            <stop offset="100%" stopColor={C_REVENUE} stopOpacity={0} />
          </linearGradient>
          <linearGradient id="dPro" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%"   stopColor={C_PROFIT} stopOpacity={0.3} />
            <stop offset="100%" stopColor={C_PROFIT} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
        <XAxis dataKey="label" fontSize={10} tickLine={false} axisLine={false}
          stroke="hsl(var(--muted-foreground))" tick={{ dy: 5 }} />
        <YAxis fontSize={10} tickLine={false} axisLine={false} width={54}
          stroke="hsl(var(--muted-foreground))" tickFormatter={M} />
        <Tooltip content={<Tip />} />
        <Area type="monotone" dataKey="revenue" name="Daromad"
          stroke={C_REVENUE} strokeWidth={2} fill="url(#dRev)"
          dot={false} activeDot={{ r: 5, strokeWidth: 0, fill: C_REVENUE }} />
        <Area type="monotone" dataKey="profit" name="Sof foyda"
          stroke={C_PROFIT} strokeWidth={2} fill="url(#dPro)"
          dot={false} activeDot={{ r: 5, strokeWidth: 0, fill: C_PROFIT }} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

/* ══════════════════════════════════════════════════════
   PROFIT BREAKDOWN (radial) — foyda vs xarajat
══════════════════════════════════════════════════════ */
function ProfitRadial({ data }: { data: ChartPoint[] }) {
  const totalRev  = data.reduce((s, d) => s + d.revenue, 0);
  const totalProf = data.reduce((s, d) => s + d.profit,  0);
  const totalCost = data.reduce((s, d) => s + d.cost,    0);
  const pct = totalRev > 0 ? Math.round((totalProf / totalRev) * 100) : 0;
  const radData = [
    { name: "Sof foyda", value: Math.max(totalProf, 0), fill: C_PROFIT },
    { name: "Xarajat",   value: Math.max(totalCost, 0), fill: C_COST   },
  ];
  return (
    <div className="flex flex-col items-center">
      <div className="relative">
        <ResponsiveContainer width={200} height={200}>
          <RadialBarChart cx="50%" cy="50%" innerRadius="55%" outerRadius="90%"
            data={radData} startAngle={90} endAngle={-270}>
            <RadialBar dataKey="value" cornerRadius={8} />
          </RadialBarChart>
        </ResponsiveContainer>
        {/* markaz ko'rsatkich */}
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <p className="text-2xl font-extrabold" style={{ color: C_PROFIT }}>{pct}%</p>
          <p className="text-[10px] text-muted-foreground">foyda ulushi</p>
        </div>
      </div>
      <div className="flex gap-4 mt-1">
        {radData.map((d) => (
          <div key={d.name} className="flex items-center gap-1.5 text-xs">
            <span className="w-2.5 h-2.5 rounded-sm" style={{ background: d.fill }} />
            <span className="text-muted-foreground">{d.name}:</span>
            <span className="font-semibold">{M(d.value)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════
   MAIN
══════════════════════════════════════════════════════ */
const Reports = () => {
  const [period, setPeriod]             = useState<Period>("monthly");
  const [chartData, setChartData]       = useState<ChartData | null>(null);
  const [chartLoading, setChartLoading] = useState(true);
  const [lowStockMeds, setLowStockMeds]     = useState<any[]>([]);
  const [expiringMeds, setExpiringMeds]     = useState<any[]>([]);
  const [topSoldMeds, setTopSoldMeds]       = useState<any[]>([]);
  const [leastSoldMeds, setLeastSoldMeds]   = useState<any[]>([]);
  const [categoryData, setCategoryData]     = useState<any[]>([]);
  const [totalStock, setTotalStock]         = useState(0);
  const [paymentData, setPaymentData]       = useState<any[]>([]);
  const [userPharmacyId, setUserPharmacyId] = useState<string | null>(null);
  const [loading, setLoading]               = useState(true);
  const { user } = useAuth();

  useEffect(() => {
    api.get<any>("/pharmacies/my")
      .then((ph) => setUserPharmacyId(ph?.id ?? null))
      .catch(() => setUserPharmacyId(null))
      .finally(() => setLoading(false));
  }, []);

  const fetchChart = useCallback(async () => {
    const pid = userPharmacyId || user?.pharmacy_id;
    if (!pid) { setChartLoading(false); return; }
    setChartLoading(true);
    try {
      const bid = user?.branch_id;
      let url = `/reports/sales/chart?period=${period}&pharmacy_id=${pid}`;
      if (bid) url += `&branch_id=${bid}`;
      const d = await api.get<ChartData>(url);
      setChartData(d ?? null);
    } catch { setChartData(null); }
    finally { setChartLoading(false); }
  }, [period, userPharmacyId, user?.pharmacy_id, user?.branch_id]);

  useEffect(() => { if (!loading) fetchChart(); }, [period, loading, fetchChart]);

  useEffect(() => {
    if (!userPharmacyId && !user?.pharmacy_id) return;
    (async () => {
      try {
        const q = user?.branch_id ? `?limit=500&branch_id=${user.branch_id}` : user?.pharmacy_id ? `?limit=500&pharmacy_id=${user.pharmacy_id}` : "?limit=500";
        const meds = await api.get<any[]>(`/medicines${q}`) ?? [];
        // if pharmacy admin (no branch_id) show only pharmacy-level meds
        const medsList = user?.pharmacy_id && !user?.branch_id ? meds.filter((m: any) => !m.branch_id) : meds;
        setTotalStock(medsList.reduce((s, m) => s + Number(m.stock_quantity), 0));
        setLowStockMeds(medsList.filter((m) => m.stock_quantity <= m.min_stock_level).slice(0, 10));
        const now = Date.now();
        setExpiringMeds(
          medsList.filter((m) => m.expire_date && +new Date(m.expire_date) <= now + 30*86400000 && +new Date(m.expire_date) >= now)
            .sort((a,b) => +new Date(a.expire_date) - +new Date(b.expire_date)).slice(0,10),
        );
        const cm: Record<string,number> = {};
        medsList.forEach((m) => { const c = m.category||"Boshqa"; cm[c]=(cm[c]||0)+1; });
        setCategoryData(Object.entries(cm).map(([name,value])=>({name,value})));

        const pid = userPharmacyId || user?.pharmacy_id;
        const bid = user?.branch_id;
        let topUrl = "/reports/sales/top-medicines?limit=20";
        if (pid) topUrl += `&pharmacy_id=${pid}`;
        if (bid) topUrl += `&branch_id=${bid}`;
        const top = await api.get<any[]>(topUrl) ?? [];
        const sorted = [...top].sort((a,b)=>b.total_quantity-a.total_quantity);
        setTopSoldMeds(sorted.slice(0,10));
        setLeastSoldMeds([...sorted].reverse().slice(0,10));

        let salesUrl = "/sales?limit=1000";
        if (pid) salesUrl += `&pharmacy_id=${pid}`;
        if (bid) salesUrl += `&branch_id=${bid}`;
        const sales = await api.get<any[]>(salesUrl) ?? [];
        const pm: Record<string,number> = {};
        sales.forEach((s) => { const k=s.payment_method||"naqd"; pm[k]=(pm[k]||0)+Number(s.total_amount); });
        setPaymentData(Object.entries(pm).map(([n,v])=>({
          name: n==="naqd"?"Naqd":n==="karta"?"Karta":n==="qarz"?"Qarz":n, value:v
        })));
      } catch { /* silent */ }
    })();
  }, [userPharmacyId, user?.pharmacy_id, user?.branch_id]);

  if (loading) return <div className="text-center py-16 text-muted-foreground">Yuklanmoqda...</div>;

  const kpi = chartData?.kpi;
  const chartArr = chartData?.chart ?? [];

  const kpiCards = [
    { title:"Bugun", subtitle: new Date().toLocaleDateString("uz-UZ",{day:"numeric",month:"long",year:"numeric"}),
      revenue: kpi?.today.revenue??0, profit: kpi?.today.profit??0,
      accentColor: C_REVENUE, icon:<CalendarDays className="w-4 h-4"/>, delay:0 },
    { title:"Joriy oy", subtitle: new Date().toLocaleDateString("uz-UZ",{month:"long",year:"numeric"}),
      revenue: kpi?.month.revenue??0, profit: kpi?.month.profit??0,
      accentColor: C_PROFIT, icon:<Calendar className="w-4 h-4"/>, delay:90 },
    { title:"Joriy yil", subtitle: String(new Date().getFullYear()),
      revenue: kpi?.year.revenue??0, profit: kpi?.year.profit??0,
      accentColor:"#f97316", icon:<CalendarRange className="w-4 h-4"/>, delay:180 },
  ];

  const periodLabel = period==="daily"?"Kunlik":period==="monthly"?"Oylik":"Yillik";

  /* ── Excel eksport ── */
  const exportAllToExcel = () => {
    const wb = XLSX.utils.book_new();
    const today = new Date().toLocaleDateString("uz-UZ");

    /* 1. KPI umumiy ko'rsatkichlar */
    const kpiRows = [
      { Ko_rsatkich: "Bugungi daromad (so'm)",    Qiymat: kpi?.today.revenue ?? 0 },
      { Ko_rsatkich: "Bugungi sof foyda (so'm)",  Qiymat: kpi?.today.profit  ?? 0 },
      { Ko_rsatkich: "Joriy oy daromad (so'm)",   Qiymat: kpi?.month.revenue ?? 0 },
      { Ko_rsatkich: "Joriy oy sof foyda (so'm)", Qiymat: kpi?.month.profit  ?? 0 },
      { Ko_rsatkich: "Joriy yil daromad (so'm)",  Qiymat: kpi?.year.revenue  ?? 0 },
      { Ko_rsatkich: "Joriy yil sof foyda (so'm)",Qiymat: kpi?.year.profit   ?? 0 },
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(kpiRows), "KPI");

    /* 2. Daromad grafigi (tanlangan davr) */
    if (chartArr.length) {
      const chartRows = chartArr.map((d) => ({
        Davr:          d.label,
        "Daromad (so'm)":    d.revenue,
        "Xarajat (so'm)":    d.cost,
        "Sof foyda (so'm)":  d.profit,
        "Sotuvlar soni":     d.sales_count,
      }));
      XLSX.utils.book_append_sheet(
        wb, XLSX.utils.json_to_sheet(chartRows),
        period === "daily" ? "Kunlik_Daromad" : period === "monthly" ? "Oylik_Daromad" : "Yillik_Daromad",
      );
    }

    /* 3. To'lov usullari */
    if (paymentData.length) {
      const total = paymentData.reduce((s, p) => s + p.value, 0);
      const pmRows = paymentData.map((p) => ({
        "To'lov usuli": p.name,
        "Summa (so'm)": Math.round(p.value),
        "Ulushi (%)":   total > 0 ? +((p.value / total) * 100).toFixed(1) : 0,
      }));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(pmRows), "Tolov_Usullari");
    }

    /* 4. Kam qoldiq dorilar */
    if (lowStockMeds.length) {
      const lsRows = lowStockMeds.map((m) => ({
        Dori:              m.name,
        Kategoriya:        m.category || "",
        "Qoldiq (dona)":   Math.floor(Number(m.stock_quantity)),
        "Minimum daraja":  m.min_stock_level,
        "Tanqis (dona)":   Math.max(0, m.min_stock_level - Number(m.stock_quantity)),
      }));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(lsRows), "Kam_Qoldiq");
    }

    /* 5. Muddati yaqin dorilar */
    if (expiringMeds.length) {
      const expRows = expiringMeds.map((m) => {
        const days = Math.ceil((+new Date(m.expire_date) - Date.now()) / 86400000);
        return {
          Dori:                m.name,
          Kategoriya:          m.category || "",
          "Muddati tugashi":   new Date(m.expire_date).toLocaleDateString("uz-UZ"),
          "Qolgan kunlar":     days,
          "Qoldiq (dona)":     Math.floor(Number(m.stock_quantity)),
        };
      });
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(expRows), "Muddati_Yaqin");
    }

    /* 6. Ko'p sotilgan dorilar */
    if (topSoldMeds.length) {
      const topRows = topSoldMeds.map((m, i) => ({
        "#":                   i + 1,
        Dori:                  m.name,
        "Sotilgan (dona)":     m.total_quantity,
        "Jami daromad (so'm)": Math.round(m.total_revenue),
      }));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(topRows), "Top_Sotilgan");
    }

    /* 7. Kam sotilgan dorilar */
    if (leastSoldMeds.length) {
      const leastRows = leastSoldMeds.map((m, i) => ({
        "#":                   i + 1,
        Dori:                  m.name,
        "Sotilgan (dona)":     m.total_quantity,
        "Jami daromad (so'm)": Math.round(m.total_revenue),
      }));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(leastRows), "Kam_Sotilgan");
    }

    /* 8. Kategoriyalar */
    if (categoryData.length) {
      const catRows = categoryData.map((c) => ({
        Kategoriya:        c.name,
        "Dorilar soni":    c.value,
      }));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(catRows), "Kategoriyalar");
    }

    /* Faylni yuklash */
    XLSX.writeFile(wb, `Hisobot_${today.replace(/\./g, "-")}.xlsx`);
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="page-title">Hisobotlar</h1>
          <p className="page-description">Moliyaviy, ombor va analitik hisobotlar</p>
        </div>
        <Button
          variant="outline"
          className="shrink-0 gap-2"
          onClick={exportAllToExcel}
          disabled={!chartData && !lowStockMeds.length}
        >
          <Download className="w-4 h-4" />
          Excel yuklab olish
        </Button>
      </div>

      <Tabs defaultValue="financial" className="space-y-6">
        <TabsList className="grid w-full grid-cols-3 max-w-md">
          <TabsTrigger value="financial">💰 Moliyaviy</TabsTrigger>
          <TabsTrigger value="inventory">📦 Ombor</TabsTrigger>
          <TabsTrigger value="analytics">📊 Analitika</TabsTrigger>
        </TabsList>

        {/* ═══════════ MOLIYAVIY ═══════════ */}
        <TabsContent value="financial" className="space-y-6">

          {/* KPI CARDLAR */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {kpiCards.map((c) => <KpiCard key={c.title} {...c} />)}
          </div>

          {/* ASOSIY DIAGRAMMA */}
          <Card>
            <CardHeader className="pb-0">
              <div className="flex items-center justify-between flex-wrap gap-3">
                <div>
                  <CardTitle className="text-base">{periodLabel} daromad va sof foyda</CardTitle>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {period==="daily"?"So'nggi 30 kun":period==="monthly"?"So'nggi 12 oy":"So'nggi 5 yil"}
                  </p>
                </div>
                {/* period toggle */}
                <div className="flex rounded-xl border bg-muted p-1 gap-1 text-xs font-medium">
                  {([["daily","Kunlik"],["monthly","Oylik"],["yearly","Yillik"]] as [Period,string][]).map(([p,l])=>(
                    <button key={p} onClick={()=>setPeriod(p)}
                      className={`px-4 py-1.5 rounded-lg transition-all ${
                        period===p ? "bg-background shadow-sm text-foreground font-semibold"
                                   : "text-muted-foreground hover:text-foreground"}`}>
                      {l}
                    </button>
                  ))}
                </div>
              </div>
              {/* legend */}
              <div className="flex items-center gap-5 text-[11px] text-muted-foreground pt-3 pb-1">
                <span className="flex items-center gap-1.5">
                  <span className="w-6 h-0.5 rounded-full inline-block" style={{background:C_REVENUE}}/>
                  Daromad
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-6 h-0.5 rounded-full inline-block" style={{background:C_PROFIT}}/>
                  <span style={{color:C_PROFIT}} className="font-medium">Sof foyda</span>
                </span>
              </div>
            </CardHeader>
            <CardContent className="pt-2">
              {chartLoading ? (
                <div className="h-72 flex items-center justify-center flex-col gap-3">
                  <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin"/>
                  <p className="text-sm text-muted-foreground">Yuklanmoqda...</p>
                </div>
              ) : !chartArr.length ? (
                <div className="h-72 flex items-center justify-center text-muted-foreground text-sm">
                  Ma'lumot yo'q
                </div>
              ) : period==="monthly" ? <MonthlyChart data={chartArr} />
                : period==="yearly"  ? <YearlyChart  data={chartArr} />
                :                      <DailyChart   data={chartArr} />
              }
            </CardContent>
          </Card>

          {/* OYLIK va YILLIK — qo'shimcha tahlil */}
          {!chartLoading && chartArr.length > 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">

              {/* Foyda ulushi — RadialBar */}
              <Card>
                <CardHeader className="pb-0">
                  <CardTitle className="text-sm">Foyda ulushi <span style={{color:C_PROFIT}}>(yashil)</span></CardTitle>
                  <p className="text-xs text-muted-foreground">Daromaddan qancha qismi sof foyda</p>
                </CardHeader>
                <CardContent className="flex justify-center pt-4">
                  <ProfitRadial data={chartArr} />
                </CardContent>
              </Card>

              {/* Har bir davr uchun foyda bar */}
              <Card>
                <CardHeader className="pb-0">
                  <CardTitle className="text-sm">Daromad va foyda taqqoslash</CardTitle>
                  <p className="text-xs text-muted-foreground">Har bir {period==="daily"?"kun":period==="monthly"?"oy":"yil"} bo'yicha</p>
                </CardHeader>
                <CardContent className="pt-3">
                  <ResponsiveContainer width="100%" height={220}>
                    <BarChart data={chartArr} margin={{top:0,right:8,left:0,bottom:0}}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false}/>
                      <XAxis dataKey="label" fontSize={10} tickLine={false} axisLine={false}
                        stroke="hsl(var(--muted-foreground))"/>
                      <YAxis fontSize={9} tickLine={false} axisLine={false} width={46}
                        stroke="hsl(var(--muted-foreground))" tickFormatter={M}/>
                      <Tooltip content={<Tip/>}/>
                      <Bar dataKey="revenue" name="Daromad" fill={C_REVENUE} radius={[4,4,0,0]} maxBarSize={32} opacity={0.85}/>
                      <Bar dataKey="profit"  name="Sof foyda" fill={C_PROFIT}  radius={[4,4,0,0]} maxBarSize={32}/>
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            </div>
          )}

          {/* TO'LOV USULLARI */}
          <Card>
            <CardHeader><CardTitle className="text-sm">To'lov usullari</CardTitle></CardHeader>
            <CardContent>
              {paymentData.length === 0 ? (
                <p className="text-center text-muted-foreground py-8 text-sm">Ma'lumot yo'q</p>
              ) : (
                <div className="space-y-3">
                  {paymentData.map((pm,i)=>{
                    const total = paymentData.reduce((s,p)=>s+p.value,0);
                    const pct   = total>0 ? (pm.value/total)*100 : 0;
                    return (
                      <div key={i}>
                        <div className="flex justify-between text-sm mb-1">
                          <span className="flex items-center gap-2">
                            {pm.name==="Naqd"?<Banknote className="w-4 h-4"/>
                              :pm.name==="Karta"?<CreditCard className="w-4 h-4"/>
                              :<DollarSign className="w-4 h-4"/>}
                            {pm.name}
                          </span>
                          <span className="font-medium">
                            {fmt(pm.value)} so'm
                            <span className="text-muted-foreground ml-1.5 text-xs">({pct.toFixed(1)}%)</span>
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-muted overflow-hidden">
                          <div className="h-full rounded-full transition-all duration-700"
                            style={{width:`${pct}%`,background:PIE_COLORS[i%PIE_COLORS.length]}}/>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ═══════════ OMBOR ═══════════ */}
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
                <p className="text-xs text-muted-foreground">Kam qoldiq dorilar</p>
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
                <AlertTriangle className="w-4 h-4 text-destructive"/>
                <CardTitle className="text-sm">Kam qoldiq dorilar</CardTitle>
              </CardHeader>
              <CardContent>
                {lowStockMeds.length===0 ? (
                  <p className="text-sm text-muted-foreground text-center py-8">Barcha dorilar yetarli</p>
                ) : (
                  <Table>
                    <TableHeader><TableRow>
                      <TableHead>Dori</TableHead>
                      <TableHead className="text-right">Qoldiq</TableHead>
                      <TableHead className="text-right">Min</TableHead>
                    </TableRow></TableHeader>
                    <TableBody>
                      {lowStockMeds.map((m)=>(
                        <TableRow key={m.id}>
                          <TableCell className="font-medium">{m.name}</TableCell>
                          <TableCell className="text-right">
                            <Badge variant={m.stock_quantity===0?"destructive":"secondary"}>{m.stock_quantity}</Badge>
                          </TableCell>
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
                <Clock className="w-4 h-4 text-yellow-600"/>
                <CardTitle className="text-sm">Muddati yaqinlashgan</CardTitle>
              </CardHeader>
              <CardContent>
                {expiringMeds.length===0 ? (
                  <p className="text-sm text-muted-foreground text-center py-8">Hozircha yo'q</p>
                ) : (
                  <Table>
                    <TableHeader><TableRow>
                      <TableHead>Dori</TableHead>
                      <TableHead className="text-right">Kun</TableHead>
                      <TableHead className="text-right">Qoldiq</TableHead>
                    </TableRow></TableHeader>
                    <TableBody>
                      {expiringMeds.map((m)=>{
                        const days=Math.ceil((+new Date(m.expire_date)-Date.now())/86400000);
                        return (
                          <TableRow key={m.id}>
                            <TableCell className="font-medium">{m.name}</TableCell>
                            <TableCell className="text-right">
                              <Badge variant={days<=5?"destructive":"secondary"}>{days} kun</Badge>
                            </TableCell>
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
              <CardHeader><CardTitle className="text-sm">Kategoriya bo'yicha</CardTitle></CardHeader>
              <CardContent>
                {categoryData.length===0 ? (
                  <p className="text-center text-muted-foreground py-12">Ma'lumot yo'q</p>
                ) : (
                  <ResponsiveContainer width="100%" height={250}>
                    <PieChart>
                      <Pie data={categoryData} cx="50%" cy="50%" outerRadius={88} dataKey="value"
                        label={({name,percent})=>`${name} ${(percent*100).toFixed(0)}%`} labelLine={false}>
                        {categoryData.map((_,i)=><Cell key={i} fill={PIE_COLORS[i%PIE_COLORS.length]}/>)}
                      </Pie>
                      <Tooltip/>
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>

            <div className="space-y-4">
              <Card>
                <CardHeader><CardTitle className="text-sm">🔥 Ko'p sotilgan</CardTitle></CardHeader>
                <CardContent className="p-0">
                  {topSoldMeds.length===0
                    ? <p className="text-sm text-muted-foreground text-center py-6">Ma'lumot yo'q</p>
                    : <div className="divide-y">
                        {topSoldMeds.slice(0,5).map((m,i)=>(
                          <div key={i} className="flex justify-between items-center px-4 py-2.5">
                            <span className="text-sm">{i+1}. {m.name}</span>
                            <Badge variant="secondary">{m.total_quantity} dona</Badge>
                          </div>
                        ))}
                      </div>}
                </CardContent>
              </Card>
              <Card>
                <CardHeader><CardTitle className="text-sm">📉 Kam sotilgan</CardTitle></CardHeader>
                <CardContent className="p-0">
                  {leastSoldMeds.length===0
                    ? <p className="text-sm text-muted-foreground text-center py-6">Ma'lumot yo'q</p>
                    : <div className="divide-y">
                        {leastSoldMeds.slice(0,5).map((m,i)=>(
                          <div key={i} className="flex justify-between items-center px-4 py-2.5">
                            <span className="text-sm">{i+1}. {m.name}</span>
                            <Badge variant="outline">{m.total_quantity} dona</Badge>
                          </div>
                        ))}
                      </div>}
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>

        {/* ═══════════ ANALITIKA ═══════════ */}
        <TabsContent value="analytics" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Sotuv tendensiyasi</CardTitle>
            </CardHeader>
            <CardContent>
              {!chartArr.length ? (
                <p className="text-center text-muted-foreground py-12">Ma'lumot yo'q</p>
              ) : (
                <ResponsiveContainer width="100%" height={320}>
                  <BarChart data={chartArr}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false}/>
                    <XAxis dataKey="label" fontSize={11} tickLine={false} axisLine={false}
                      stroke="hsl(var(--muted-foreground))"/>
                    <YAxis fontSize={10} tickLine={false} axisLine={false} width={54}
                      stroke="hsl(var(--muted-foreground))" tickFormatter={M}/>
                    <Tooltip content={<Tip/>}/>
                    <Bar dataKey="revenue" name="Daromad"   fill={C_REVENUE} radius={[4,4,0,0]} opacity={0.85}/>
                    <Bar dataKey="profit"  name="Sof foyda" fill={C_PROFIT}  radius={[4,4,0,0]}/>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-sm">Eng ko'p sotilgan top 10</CardTitle></CardHeader>
            <CardContent>
              {topSoldMeds.length===0 ? (
                <p className="text-center text-muted-foreground py-8">Ma'lumot yo'q</p>
              ) : (
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={topSoldMeds.slice(0,10)} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))"/>
                    <XAxis type="number" fontSize={10} stroke="hsl(var(--muted-foreground))"/>
                    <YAxis type="category" dataKey="name" width={130} fontSize={10}
                      stroke="hsl(var(--muted-foreground))"/>
                    <Tooltip formatter={(v:number)=>[`${v} dona`,"Sotildi"]}/>
                    <Bar dataKey="total_quantity" name="Sotildi" fill={C_PROFIT} radius={[0,4,4,0]}/>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default Reports;

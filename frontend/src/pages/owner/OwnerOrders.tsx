import { useState, useMemo } from "react";
import { api } from "@/lib/api";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  ClipboardList, Clock, CheckCircle2, Truck, ShoppingBag,
  XCircle, Package, Download, Factory, Building2, Hash, Percent, TrendingUp, BadgePercent,
} from "lucide-react";
import { format } from "date-fns";
import { fmtFull } from "@/lib/utils";
import * as XLSX from "xlsx";
import { toast } from "sonner";

const STATUS_TABS = [
  { key: "all",       label: "Barchasi",       icon: ClipboardList },
  { key: "pending",   label: "Kutilmoqda",     icon: Clock },
  { key: "confirmed", label: "Tasdiqlangan",   icon: CheckCircle2 },
  { key: "shipped",   label: "Jo'natildi",     icon: Truck },
  { key: "delivered", label: "Yetkazildi",     icon: ShoppingBag },
  { key: "cancelled", label: "Bekor qilingan", icon: XCircle },
] as const;

const STATUS_BADGE: Record<string, string> = {
  pending:   "bg-yellow-100 text-yellow-800 border-yellow-200",
  confirmed: "bg-blue-100 text-blue-800 border-blue-200",
  shipped:   "bg-purple-100 text-purple-800 border-purple-200",
  delivered: "bg-green-100 text-green-800 border-green-200",
  cancelled: "bg-red-100 text-red-800 border-red-200",
};

const STATUS_LABEL: Record<string, string> = {
  pending:   "Kutilmoqda",
  confirmed: "Tasdiqlangan",
  shipped:   "Jo'natildi",
  delivered: "Yetkazildi",
  cancelled: "Bekor qilingan",
};

const OwnerOrders = () => {
  const [activeTab, setActiveTab] = useState("all");
  const [exportMonth, setExportMonth] = useState("");
  const [exportYear, setExportYear] = useState(new Date().getFullYear().toString());
  const [expanded, setExpanded] = useState<string | null>(null);
  const [commissionInput, setCommissionInput] = useState("");

  const queryClient = useQueryClient();

  const { data: orders = [], isLoading } = useQuery({
    queryKey: ["owner-orders"],
    queryFn: () => api.get<any[]>("/orders?limit=1000"),
  });

  const { data: commissionSettings } = useQuery({
    queryKey: ["commission-settings"],
    queryFn: () => api.get<any>("/marketplace/commission/settings"),
  });

  const { data: commissionStats } = useQuery({
    queryKey: ["commission-stats"],
    queryFn: () => api.get<any>("/marketplace/commission/stats"),
  });

  const updateCommission = useMutation({
    mutationFn: (percent: number) =>
      api.put("/marketplace/commission/settings", { commission_percent: percent }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["commission-settings"] });
      queryClient.invalidateQueries({ queryKey: ["commission-stats"] });
      toast.success("Komissiya foizi yangilandi");
      setCommissionInput("");
    },
    onError: () => toast.error("Xatolik yuz berdi"),
  });

  const handleUpdateCommission = () => {
    const val = parseFloat(commissionInput);
    if (isNaN(val) || val < 0 || val > 100) {
      toast.error("0 dan 100 gacha bo'lgan raqam kiriting");
      return;
    }
    updateCommission.mutate(val);
  };

  const displayed = useMemo(() =>
    activeTab === "all" ? orders : orders.filter((o: any) => o.status === activeTab),
    [orders, activeTab]
  );

  const stats = useMemo(() => ({
    total:     orders.length,
    pending:   orders.filter((o: any) => o.status === "pending").length,
    confirmed: orders.filter((o: any) => o.status === "confirmed").length,
    delivered: orders.filter((o: any) => o.status === "delivered").length,
    revenue:   orders
      .filter((o: any) => o.status === "delivered")
      .reduce((s: number, o: any) => s + Number(o.total_amount), 0),
  }), [orders]);

  const exportToExcel = (period: "month" | "year") => {
    let filtered = orders as any[];

    if (period === "month" && exportMonth) {
      const [year, month] = exportMonth.split("-");
      filtered = orders.filter((o: any) => {
        const d = new Date(o.created_at);
        return d.getFullYear().toString() === year &&
          (d.getMonth() + 1).toString().padStart(2, "0") === month;
      });
    } else if (period === "year" && exportYear) {
      filtered = orders.filter((o: any) =>
        new Date(o.created_at).getFullYear().toString() === exportYear
      );
    }

    const rows = filtered.flatMap((order: any) => {
      const base = {
        "Buyurtma #":    order.order_number,
        "Zavod":         order.factory_name || "—",
        "Dorixona":      order.pharmacy_name || "—",
        "Holat":         STATUS_LABEL[order.status] || order.status,
        "Jami (so'm)":   Number(order.total_amount),
        "Sana":          format(new Date(order.created_at), "dd.MM.yyyy HH:mm"),
      };
      if (!order.items?.length) {
        return [{ ...base, "Dori": "—", "Miqdor": "", "Birlik": "", "Birlik narx": "", "Jami narx": "" }];
      }
      return order.items.map((item: any, idx: number) => ({
        ...(idx === 0 ? base : { "Buyurtma #": "", "Zavod": "", "Dorixona": "", "Holat": "", "Jami (so'm)": "", "Sana": "" }),
        "Dori":        item.product_name || "—",
        "Miqdor":      item.quantity,
        "Birlik":      item.product_unit || "dona",
        "Birlik narx": Number(item.unit_price),
        "Jami narx":   Number(item.total_price),
      }));
    });

    const ws = XLSX.utils.json_to_sheet(rows);

    // Ustun kengliklarini avtomatik sozlash
    const colWidths = Object.keys(rows[0] ?? {}).map((k) => ({
      wch: Math.max(k.length, 14),
    }));
    ws["!cols"] = colWidths;

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Buyurtmalar");
    const name = period === "month"
      ? `Buyurtmalar_${exportMonth}.xlsx`
      : `Buyurtmalar_${exportYear}.xlsx`;
    XLSX.writeFile(wb, name);
  };

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl md:text-2xl font-bold text-foreground flex items-center gap-2">
            <ClipboardList className="w-6 h-6 text-primary" /> Barcha Buyurtmalar
          </h1>
          <p className="text-sm text-muted-foreground">
            Zavodlardan dorixonalarga kelgan barcha buyurtmalar (faqat ko'rish)
          </p>
        </div>

        {/* Excel export */}
        <Dialog>
          <DialogTrigger asChild>
            <Button size="sm" variant="outline" className="w-full sm:w-auto">
              <Download className="w-4 h-4 mr-1.5" /> Excel yuklab olish
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Buyurtmalarni yuklab olish</DialogTitle>
            </DialogHeader>
            <div className="space-y-5 py-4">
              {/* Oylik */}
              <div className="space-y-2">
                <label className="text-sm font-medium block">Oylik hisobot</label>
                <div className="flex gap-2">
                  <input
                    type="month"
                    value={exportMonth}
                    onChange={(e) => setExportMonth(e.target.value)}
                    className="flex-1 px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                  <Button
                    size="sm"
                    onClick={() => exportMonth && exportToExcel("month")}
                    disabled={!exportMonth}
                  >
                    Yukla
                  </Button>
                </div>
              </div>
              {/* Yillik */}
              <div className="space-y-2">
                <label className="text-sm font-medium block">Yillik hisobot</label>
                <div className="flex gap-2">
                  <input
                    type="number"
                    min="2020"
                    max={new Date().getFullYear()}
                    value={exportYear}
                    onChange={(e) => setExportYear(e.target.value)}
                    className="flex-1 px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                  <Button size="sm" onClick={() => exportToExcel("year")}>Yukla</Button>
                </div>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {/* Komissiya panel */}
      <div className="rounded-xl border bg-gradient-to-r from-violet-50 to-purple-50 p-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-violet-100 flex items-center justify-center flex-shrink-0">
              <Percent className="w-5 h-5 text-violet-600" />
            </div>
            <div>
              <p className="text-sm font-semibold text-violet-900">Marketplace komissiyasi</p>
              <p className="text-xs text-violet-600">
                Joriy foiz:{" "}
                <span className="font-bold text-violet-800 text-sm">
                  {commissionSettings?.commission_percent ?? "—"}%
                </span>
              </p>
            </div>
          </div>

          {/* Komissiya statistika */}
          <div className="flex gap-4 text-center">
            <div>
              <p className="text-xs text-muted-foreground">Bugun</p>
              <p className="font-bold text-sm text-violet-700 tabular-nums">
                {fmtFull(commissionStats?.summary?.today?.commission ?? 0)} so'm
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Bu oy</p>
              <p className="font-bold text-sm text-violet-700 tabular-nums">
                {fmtFull(commissionStats?.summary?.month?.commission ?? 0)} so'm
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Jami</p>
              <p className="font-bold text-sm text-violet-700 tabular-nums">
                {fmtFull(commissionStats?.summary?.all_time?.commission ?? 0)} so'm
              </p>
            </div>
          </div>

          {/* Foizni o'zgartirish */}
          <div className="flex items-center gap-2 flex-shrink-0">
            <Input
              type="number"
              min="0"
              max="100"
              step="0.1"
              placeholder={`${commissionSettings?.commission_percent ?? 1}%`}
              value={commissionInput}
              onChange={(e) => setCommissionInput(e.target.value)}
              className="w-24 text-sm h-9"
            />
            <Button
              size="sm"
              onClick={handleUpdateCommission}
              disabled={updateCommission.isPending || !commissionInput}
              className="bg-violet-600 hover:bg-violet-700 text-white h-9"
            >
              <TrendingUp className="w-3.5 h-3.5 mr-1" />
              Saqlash
            </Button>
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: "Jami buyurtma",  value: stats.total,     icon: ClipboardList, color: "text-primary",    bg: "bg-primary/10" },
          { label: "Kutilmoqda",     value: stats.pending,   icon: Clock,         color: "text-yellow-600", bg: "bg-yellow-50" },
          { label: "Tasdiqlangan",   value: stats.confirmed, icon: CheckCircle2,  color: "text-blue-600",   bg: "bg-blue-50" },
          { label: "Yetkazildi",     value: stats.delivered, icon: ShoppingBag,   color: "text-green-600",  bg: "bg-green-50" },
        ].map(({ label, value, icon: Icon, color, bg }) => (
          <div key={label} className="rounded-xl border bg-card p-4 flex items-center gap-3">
            <div className={`w-10 h-10 rounded-xl ${bg} flex items-center justify-center flex-shrink-0`}>
              <Icon className={`w-5 h-5 ${color}`} />
            </div>
            <div>
              <p className="text-lg font-bold">{value}</p>
              <p className="text-xs text-muted-foreground">{label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Revenue banner */}
      {stats.revenue > 0 && (
        <div className="rounded-xl border bg-gradient-to-r from-green-50 to-emerald-50 p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-muted-foreground font-medium">Yetkazilgan buyurtmalardan umumiy summa</p>
            <p className="text-2xl font-bold text-green-700 tabular-nums">
              {fmtFull(stats.revenue)} so'm
            </p>
          </div>
          <ShoppingBag className="w-10 h-10 text-green-200" />
        </div>
      )}

      {/* Status tabs */}
      <div className="flex gap-1.5 flex-wrap">
        {STATUS_TABS.map(({ key, label }) => {
          const count = key === "all"
            ? orders.length
            : orders.filter((o: any) => o.status === key).length;
          return (
            <button
              key={key}
              onClick={() => setActiveTab(key)}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all flex items-center gap-1.5 ${
                activeTab === key
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "bg-muted text-muted-foreground hover:bg-muted/80"
              }`}
            >
              {label}
              {count > 0 && (
                <span className={`text-xs rounded-full px-1.5 py-0.5 font-bold ${
                  activeTab === key ? "bg-white/20" : "bg-background"
                }`}>
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Table */}
      {isLoading ? (
        <div className="flex justify-center py-20">
          <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        </div>
      ) : displayed.length === 0 ? (
        <div className="text-center py-20 text-muted-foreground">
          <Package className="w-14 h-14 mx-auto mb-3 opacity-25" />
          <p className="font-medium">Buyurtmalar topilmadi</p>
        </div>
      ) : (
        <div className="rounded-xl border bg-card overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/40">
                <th className="text-left px-4 py-3 font-semibold text-muted-foreground text-xs uppercase tracking-wide">Buyurtma #</th>
                <th className="text-left px-4 py-3 font-semibold text-muted-foreground text-xs uppercase tracking-wide">Zavod</th>
                <th className="text-left px-4 py-3 font-semibold text-muted-foreground text-xs uppercase tracking-wide">Dorixona</th>
                <th className="text-left px-4 py-3 font-semibold text-muted-foreground text-xs uppercase tracking-wide">Sana</th>
                <th className="text-center px-4 py-3 font-semibold text-muted-foreground text-xs uppercase tracking-wide">Mahsulotlar</th>
                <th className="text-right px-4 py-3 font-semibold text-muted-foreground text-xs uppercase tracking-wide">Jami</th>
                <th className="text-right px-4 py-3 font-semibold text-muted-foreground text-xs uppercase tracking-wide">Komissiya</th>
                <th className="text-center px-4 py-3 font-semibold text-muted-foreground text-xs uppercase tracking-wide">Holat</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {displayed.map((o: any) => (
                <>
                  <tr
                    key={o.id}
                    className="hover:bg-muted/30 transition-colors cursor-pointer"
                    onClick={() => setExpanded(expanded === o.id ? null : o.id)}
                  >
                    {/* Buyurtma raqami */}
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5 font-mono font-bold text-primary text-sm">
                        <Hash className="w-3.5 h-3.5 opacity-60" />
                        {o.order_number}
                      </div>
                    </td>

                    {/* Zavod */}
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <Factory className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
                        <span className="font-medium truncate max-w-[140px]">
                          {o.factory_name || "—"}
                        </span>
                      </div>
                    </td>

                    {/* Dorixona */}
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <Building2 className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
                        <span className="truncate max-w-[140px]">
                          {o.pharmacy_name || "—"}
                        </span>
                      </div>
                    </td>

                    {/* Sana */}
                    <td className="px-4 py-3 text-muted-foreground whitespace-nowrap text-xs">
                      {format(new Date(o.created_at), "dd.MM.yyyy HH:mm")}
                    </td>

                    {/* Mahsulotlar soni */}
                    <td className="px-4 py-3 text-center">
                      <span className="inline-flex items-center gap-1 text-xs bg-muted px-2 py-0.5 rounded-full">
                        <Package className="w-3 h-3" />
                        {(o.items || []).length} xil
                      </span>
                    </td>

                    {/* Jami summa */}
                    <td className="px-4 py-3 text-right font-bold tabular-nums text-primary">
                      {fmtFull(Number(o.total_amount))} <span className="font-normal text-muted-foreground text-xs">so'm</span>
                    </td>

                    {/* Komissiya */}
                    <td className="px-4 py-3 text-right">
                      {o.commission_amount != null ? (
                        <div className="flex flex-col items-end gap-0.5">
                          <span className="font-semibold tabular-nums text-violet-700 text-sm">
                            {fmtFull(Number(o.commission_amount))} <span className="font-normal text-xs">so'm</span>
                          </span>
                          <span className="inline-flex items-center gap-0.5 text-[10px] text-violet-500 bg-violet-50 px-1.5 py-0.5 rounded-full">
                            <BadgePercent className="w-2.5 h-2.5" />
                            {o.commission_percent}%
                          </span>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </td>

                    {/* Holat */}
                    <td className="px-4 py-3 text-center">
                      <Badge className={`${STATUS_BADGE[o.status]} border text-xs font-medium`}>
                        {STATUS_LABEL[o.status] || o.status}
                      </Badge>
                    </td>
                  </tr>

                  {/* Expand — dori ro'yxati */}
                  {expanded === o.id && (o.items || []).length > 0 && (
                    <tr key={`${o.id}-items`} className="bg-muted/20">
                      <td colSpan={7} className="px-6 pb-4 pt-2">
                        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">
                          Buyurtma tarkibi
                        </p>
                        <div className="rounded-lg border bg-background overflow-hidden">
                          <table className="w-full text-xs">
                            <thead>
                              <tr className="border-b bg-muted/30">
                                <th className="text-left px-3 py-2 font-semibold">Dori nomi</th>
                                <th className="text-center px-3 py-2 font-semibold">Miqdor</th>
                                <th className="text-right px-3 py-2 font-semibold">Birlik narx</th>
                                <th className="text-right px-3 py-2 font-semibold">Jami narx</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y">
                              {o.items.map((item: any) => (
                                <tr key={item.id} className="hover:bg-muted/20">
                                  <td className="px-3 py-2 flex items-center gap-2">
                                    <div className="w-5 h-5 rounded bg-primary/10 flex items-center justify-center flex-shrink-0">
                                      <Package className="w-3 h-3 text-primary" />
                                    </div>
                                    <span className="font-medium">{item.product_name || "—"}</span>
                                  </td>
                                  <td className="px-3 py-2 text-center tabular-nums font-semibold">
                                    {item.quantity} <span className="text-muted-foreground font-normal">{item.product_unit}</span>
                                  </td>
                                  <td className="px-3 py-2 text-right tabular-nums">
                                    {fmtFull(Number(item.unit_price))} so'm
                                  </td>
                                  <td className="px-3 py-2 text-right tabular-nums font-bold text-primary">
                                    {fmtFull(Number(item.total_price))} so'm
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                        {o.notes && (
                          <p className="text-xs text-muted-foreground mt-2 italic">
                            Izoh: "{o.notes}"
                          </p>
                        )}
                      </td>
                    </tr>
                  )}
                </>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default OwnerOrders;

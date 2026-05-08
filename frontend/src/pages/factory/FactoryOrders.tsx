import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { fmtMoney, fmtFull } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  ClipboardList, Package, Clock, CheckCircle2,
  Truck, ShoppingBag, XCircle, Hash, StickyNote, Building2,
  TrendingUp, Percent, CalendarDays, CalendarRange,
} from "lucide-react";
import { format } from "date-fns";
import { useToast } from "@/hooks/use-toast";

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

const NEXT_STATUSES: Record<string, { value: string; label: string }[]> = {
  pending:   [{ value: "confirmed", label: "Tasdiqlash" }, { value: "cancelled", label: "Bekor qilish" }],
  confirmed: [{ value: "shipped",   label: "Jo'natish"  }, { value: "cancelled", label: "Bekor qilish" }],
  shipped:   [{ value: "delivered", label: "Yetkazildi" }],
};

const FactoryOrders = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState("all");

  const { data: orders = [], isLoading } = useQuery({
    queryKey: ["factory-orders"],
    queryFn: () => api.get<any[]>("/orders?limit=500"),
  });

  const { data: commSettings } = useQuery({
    queryKey: ["commission-settings"],
    queryFn: () => api.get<{ commission_percent: number }>("/marketplace/commission/settings"),
  });

  const { data: commStats } = useQuery({
    queryKey: ["commission-my-stats"],
    queryFn: () => api.get<any>("/marketplace/commission/my-stats"),
  });

  const commPct = commSettings?.commission_percent ?? 0;

  const updateMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.patch(`/orders/${id}`, { status }),
    onSuccess: () => {
      toast({ title: "Holat yangilandi" });
      queryClient.invalidateQueries({ queryKey: ["factory-orders"] });
    },
    onError: (e: any) => {
      toast({ title: "Xatolik", description: e.message, variant: "destructive" });
    },
  });

  const stats = useMemo(() => ({
    total:     orders.length,
    pending:   orders.filter((o: any) => o.status === "pending").length,
    confirmed: orders.filter((o: any) => o.status === "confirmed").length,
    delivered: orders.filter((o: any) => o.status === "delivered").length,
    revenue:   orders
      .filter((o: any) => o.status === "delivered")
      .reduce((s: number, o: any) => s + Number(o.total_amount), 0),
  }), [orders]);

  const displayed = useMemo(() =>
    activeTab === "all" ? orders : orders.filter((o: any) => o.status === activeTab),
    [orders, activeTab]
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div>
        <h1 className="text-xl md:text-2xl font-bold text-foreground flex items-center gap-2">
          <ClipboardList className="w-6 h-6 text-primary" /> Buyurtmalar
        </h1>
        <p className="text-sm text-muted-foreground">Marketplacedagi mahsulotlaringizga kelgan buyurtmalar</p>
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

      {/* Revenue card */}
      {stats.revenue > 0 && (
        <div className="rounded-xl border bg-gradient-to-r from-primary/5 to-primary/10 p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-muted-foreground font-medium">Yetkazilgan buyurtmalardan tushum</p>
            <p className="text-2xl font-bold text-primary tabular-nums">{fmtMoney(stats.revenue)} so'm</p>
          </div>
          <ShoppingBag className="w-10 h-10 text-primary/30" />
        </div>
      )}

      {/* Commission summary — har doim ko'rinadi */}
      <div className="rounded-xl border bg-gradient-to-r from-violet-50 to-purple-50 dark:from-violet-950/30 dark:to-purple-950/30 p-4 space-y-3">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-violet-100 dark:bg-violet-900/50 flex items-center justify-center">
            <Percent className="w-4 h-4 text-violet-600" />
          </div>
          <div>
            <p className="text-sm font-semibold text-violet-800 dark:text-violet-300">
              PharmaHub marketplace komissiyasi
              {commPct > 0 && <span> — {commPct}%</span>}
            </p>
            <p className="text-xs text-muted-foreground">Har bir tasdiqlangan buyurtmadan olinadi</p>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: "Bugun",   value: commStats?.summary?.today  ?? 0, icon: TrendingUp  },
            { label: "Shu oy",  value: commStats?.summary?.month  ?? 0, icon: CalendarDays },
            { label: "Shu yil", value: commStats?.summary?.year   ?? 0, icon: CalendarRange },
            { label: "Jami",    value: commStats?.summary?.total  ?? 0, icon: Percent      },
          ].map(({ label, value, icon: Icon }) => (
            <div key={label} className="bg-white/70 dark:bg-black/20 rounded-lg p-3 flex items-center gap-2.5">
              <Icon className="w-4 h-4 text-violet-500 flex-shrink-0" />
              <div>
                <p className="text-xs text-muted-foreground">{label}</p>
                <p className="text-sm font-bold text-violet-700 dark:text-violet-300 tabular-nums">
                  {fmtMoney(value)} so'm
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Status Tabs */}
      <div className="flex gap-1.5 flex-wrap">
        {STATUS_TABS.map(({ key, label }) => {
          const count = key === "all" ? orders.length : orders.filter((o: any) => o.status === key).length;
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

      {/* Orders */}
      {isLoading ? (
        <div className="flex justify-center py-16">
          <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        </div>
      ) : displayed.length === 0 ? (
        <div className="text-center py-16 text-muted-foreground">
          <Package className="w-14 h-14 mx-auto mb-3 opacity-30" />
          <p className="font-medium">Buyurtmalar topilmadi</p>
          <p className="text-sm mt-1">Bu holat bo'yicha buyurtmalar yo'q</p>
        </div>
      ) : (
        <div className="space-y-4">
          {displayed.map((order: any) => (
            <Card key={order.id} className="overflow-hidden shadow-sm">
              <CardContent className="p-0">

                {/* ── Order header ── */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3 border-b bg-muted/40">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1.5 text-primary font-mono font-bold text-sm">
                      <Hash className="w-3.5 h-3.5" />{order.order_number}
                    </div>
                    <Badge className={`${STATUS_BADGE[order.status]} border text-xs font-medium`}>
                      {STATUS_LABEL[order.status] || order.status}
                    </Badge>
                    <span className="text-xs text-muted-foreground">
                      {format(new Date(order.created_at), "dd.MM.yyyy  HH:mm")}
                    </span>
                    {order.pharmacy_id && (
                      <span className="flex items-center gap-1 text-xs text-muted-foreground bg-muted px-2 py-0.5 rounded-full">
                        <Building2 className="w-3 h-3" /> Dorixona
                      </span>
                    )}
                  </div>
                  {NEXT_STATUSES[order.status] && (
                    <Select
                      value={order.status}
                      onValueChange={(v) => updateMutation.mutate({ id: order.id, status: v })}
                      disabled={updateMutation.isPending}
                    >
                      <SelectTrigger className="h-8 text-xs w-[150px] self-start sm:self-auto">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {NEXT_STATUSES[order.status].map((s) => (
                          <SelectItem key={s.value} value={s.value}>
                            {s.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>

                {/* ── Items table header (desktop) ── */}
                {(order.items || []).length > 0 && (
                  <div className="hidden sm:grid grid-cols-[1fr_auto_auto_auto] gap-x-6 px-4 py-2 bg-muted/20 border-b text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    <span>Dori nomi</span>
                    <span className="text-center">Miqdori</span>
                    <span className="text-right">Birlik narxi</span>
                    <span className="text-right">Jami narxi</span>
                  </div>
                )}

                {/* ── Items ── */}
                <div className="divide-y">
                  {(order.items || []).map((item: any) => (
                    <div key={item.id} className="px-4 py-3">

                      {/* Mobile */}
                      <div className="sm:hidden space-y-1.5">
                        <div className="flex items-start gap-2">
                          <div className="w-6 h-6 rounded bg-primary/10 flex items-center justify-center flex-shrink-0 mt-0.5">
                            <Package className="w-3.5 h-3.5 text-primary" />
                          </div>
                          <p className="font-semibold text-sm leading-snug">{item.product_name || "—"}</p>
                        </div>
                        <div className="ml-8 grid grid-cols-3 gap-2 text-xs">
                          <div>
                            <p className="text-muted-foreground">Miqdori</p>
                            <p className="font-semibold tabular-nums">{item.quantity} {item.product_unit}</p>
                          </div>
                          <div>
                            <p className="text-muted-foreground">Birlik narxi</p>
                            <p className="font-semibold tabular-nums">{fmtFull(Number(item.unit_price))} so'm</p>
                          </div>
                          <div>
                            <p className="text-muted-foreground">Jami</p>
                            <p className="font-bold text-primary tabular-nums">{fmtFull(Number(item.total_price))} so'm</p>
                          </div>
                        </div>
                      </div>

                      {/* Desktop */}
                      <div className="hidden sm:grid grid-cols-[1fr_auto_auto_auto] gap-x-6 items-center">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
                            <Package className="w-3.5 h-3.5 text-primary" />
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-sm">{item.product_name || "—"}</p>
                            <p className="text-xs text-muted-foreground">{item.product_unit}</p>
                          </div>
                        </div>
                        <div className="text-center">
                          <p className="font-bold text-sm tabular-nums">{item.quantity}</p>
                          <p className="text-xs text-muted-foreground">{item.product_unit}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-sm tabular-nums font-medium">{fmtFull(Number(item.unit_price))}</p>
                          <p className="text-xs text-muted-foreground">so'm</p>
                        </div>
                        <div className="text-right min-w-[110px]">
                          <p className="font-bold text-sm tabular-nums text-primary">{fmtFull(Number(item.total_price))}</p>
                          <p className="text-xs text-muted-foreground">so'm</p>
                        </div>
                      </div>

                    </div>
                  ))}
                </div>

                {/* ── Footer ── */}
                <div className="px-4 py-3 border-t bg-muted/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex flex-col gap-1 text-xs text-muted-foreground">
                    {order.notes && (
                      <span className="flex items-center gap-1">
                        <StickyNote className="w-3.5 h-3.5" />
                        <span className="italic">"{order.notes}"</span>
                      </span>
                    )}
                    {(order.items || []).length > 0 && (
                      <span>{(order.items || []).length} xil mahsulot</span>
                    )}
                  </div>
                  <div className="flex flex-col sm:flex-row items-end sm:items-center gap-2 self-end sm:self-auto">
                    {["confirmed","shipped","delivered"].includes(order.status) && (order.commission_amount != null || commPct > 0) && (
                      <div className="flex items-center gap-1.5 bg-violet-50 dark:bg-violet-950/30 border border-violet-200 dark:border-violet-800 rounded-lg px-2.5 py-1">
                        <Percent className="w-3 h-3 text-violet-500" />
                        <span className="text-xs text-violet-600 dark:text-violet-300 font-medium">
                          Komissiya ({order.commission_percent ?? commPct}%):
                        </span>
                        <span className="text-xs font-bold text-violet-700 dark:text-violet-200 tabular-nums">
                          {fmtFull(
                            order.commission_amount != null
                              ? Number(order.commission_amount)
                              : Math.round(Number(order.total_amount) * commPct / 100)
                          )} so'm
                        </span>
                      </div>
                    )}
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-muted-foreground">Buyurtma jami:</span>
                      <span className="font-bold text-lg text-primary tabular-nums">
                        {fmtFull(Number(order.total_amount))} so'm
                      </span>
                    </div>
                  </div>
                </div>

              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};

export default FactoryOrders;

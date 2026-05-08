import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { fmtMoney, fmtFull } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  ClipboardList, Package, Clock, CheckCircle2, Truck,
  XCircle, ShoppingBag, Ban, Hash, Building2, StickyNote,
  Download, Edit2, Save, Loader2,
} from "lucide-react";
import { format } from "date-fns";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import * as XLSX from "xlsx";

const STATUS_TABS = [
  { key: "all",       label: "Barchasi",       icon: ClipboardList },
  { key: "pending",   label: "Kutilmoqda",     icon: Clock },
  { key: "confirmed", label: "Tasdiqlangan",   icon: CheckCircle2 },
  { key: "shipped",   label: "Yetkazilmoqda",  icon: Truck },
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
  shipped:   "Yetkazilmoqda",
  delivered: "Yetkazildi",
  cancelled: "Bekor qilingan",
};

const Orders = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<string>("all");
  const [editingOrder, setEditingOrder] = useState<any>(null);
  const [newStatus, setNewStatus] = useState<string>("");
  const [exportMonth, setExportMonth] = useState<string>("");
  const [exportYear, setExportYear] = useState<string>(new Date().getFullYear().toString());

  const { user } = useAuth();

  const { data: orders = [], isLoading } = useQuery({
    queryKey: ["my-orders", user?.pharmacy_id, user?.branch_id, user?.role],
    queryFn: () => {
      if (user?.role === "owner") {
        return api.get<any[]>(`/orders?limit=500`).then((list) => list ?? []);
      }
      if (user?.role === "factory_owner") {
        return api.get<any[]>(`/orders?limit=500&factory_id=${user.factory_id}`).then((list) => list ?? []);
      }
      const q = user?.branch_id ? `?limit=500&pharmacy_id=${user.pharmacy_id}`
        : user?.pharmacy_id ? `?limit=500&pharmacy_id=${user.pharmacy_id}`
        : `?limit=500`;
      return api.get<any[]>(`/orders${q}`).then((list) => list ?? []);
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/orders/${id}`),
    onSuccess: () => {
      toast({ title: "Buyurtma bekor qilindi" });
      queryClient.invalidateQueries({ queryKey: ["my-orders"] });
    },
    onError: (e: any) => {
      toast({ title: "Xatolik", description: e.message, variant: "destructive" });
    },
  });

  const updateStatusMutation = useMutation({
    mutationFn: (data: { id: string; status: string }) =>
      api.patch(`/orders/${data.id}`, { status: data.status }),
    onSuccess: () => {
      toast({ title: "Buyurtma yangilandi" });
      queryClient.invalidateQueries({ queryKey: ["my-orders"] });
      setEditingOrder(null);
      setNewStatus("");
    },
    onError: (e: any) => {
      toast({ title: "Xatolik", description: e.message, variant: "destructive" });
    },
  });

  const scopedOrders = useMemo(() => {
    if (user?.role === "owner") return orders;
    if (user?.role === "factory_owner") return orders;
    if (user?.branch_id) return (orders ?? []).filter((o: any) => o.branch_id === user.branch_id);
    if (user?.pharmacy_id && !user?.branch_id) return (orders ?? []).filter((o: any) => !o.branch_id);
    return orders ?? [];
  }, [orders, user?.branch_id, user?.pharmacy_id, user?.role]);

  const stats = useMemo(() => ({
    total:     scopedOrders.length,
    pending:   scopedOrders.filter((o: any) => o.status === "pending").length,
    confirmed: scopedOrders.filter((o: any) => o.status === "confirmed").length,
    delivered: scopedOrders.filter((o: any) => o.status === "delivered").length,
  }), [scopedOrders]);

  const displayed = useMemo(() =>
    activeTab === "all" ? scopedOrders : scopedOrders.filter((o: any) => o.status === activeTab),
    [scopedOrders, activeTab]
  );

  const exportToExcel = (period: "month" | "year") => {
    const now = new Date();
    let filtered = scopedOrders;

    if (period === "month" && exportMonth) {
      const [year, month] = exportMonth.split("-");
      filtered = scopedOrders.filter((o: any) => {
        const oDate = new Date(o.created_at);
        return oDate.getFullYear().toString() === year && (oDate.getMonth() + 1).toString().padStart(2, "0") === month;
      });
    } else if (period === "year" && exportYear) {
      filtered = scopedOrders.filter((o: any) => {
        const oDate = new Date(o.created_at);
        return oDate.getFullYear().toString() === exportYear;
      });
    }

    const rows = filtered.flatMap((order: any) => {
      const baseRow = {
        "Buyurtma #": order.order_number,
        "Pharmacy": order.pharmacy_name || "—",
        "Holat": STATUS_LABEL[order.status] || order.status,
        "Jami Narx": Number(order.total_amount),
        "Sana": format(new Date(order.created_at), "dd.MM.yyyy HH:mm"),
      };

      if (!order.items || order.items.length === 0) {
        return [{ ...baseRow, "Mahsulot": "—", "Miqdor": "", "Narx": "" }];
      }

      return order.items.map((item: any, idx: number) => ({
        ...(idx === 0 ? baseRow : { "Buyurtma #": "", "Pharmacy": "", "Holat": "", "Jami Narx": "", "Sana": "" }),
        "Mahsulot": item.product_name || "—",
        "Miqdor": item.quantity,
        "Birlik": item.product_unit || "dona",
        "Birlik Narx": Number(item.unit_price),
        "Jami": Number(item.total_price),
      }));
    });

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Buyurtmalar");
    const fileName = period === "month" ? `Buyurtmalar_${exportMonth}.xlsx` : `Buyurtmalar_${exportYear}.xlsx`;
    XLSX.writeFile(wb, fileName);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl md:text-2xl font-bold text-foreground flex items-center gap-2">
            <ClipboardList className="w-6 h-6 text-primary" />
            {user?.role === "owner" ? "Barcha Buyurtmalar" : "Buyurtmalarim"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {user?.role === "owner" ? "Tizimda barcha buyurtmalar" : "Marketplacedan bergan buyurtmalaringiz"}
          </p>
        </div>

        {user?.role === "owner" && (
          <Dialog>
            <DialogTrigger asChild>
              <Button size="sm" variant="outline" className="w-full sm:w-auto">
                <Download className="w-4 h-4 mr-1" /> Excel
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-md">
              <DialogHeader><DialogTitle>Buyurtmalarni yuklab olish</DialogTitle></DialogHeader>
              <div className="space-y-4 py-4">
                <div>
                  <label className="text-sm font-medium mb-2 block">Oylik</label>
                  <div className="flex gap-2">
                    <input type="month" value={exportMonth} onChange={(e) => setExportMonth(e.target.value)} className="flex-1 px-3 py-2 border rounded-lg text-sm" />
                    <Button size="sm" onClick={() => exportMonth && exportToExcel("month")} disabled={!exportMonth}>Yukla</Button>
                  </div>
                </div>
                <div>
                  <label className="text-sm font-medium mb-2 block">Yillik</label>
                  <div className="flex gap-2">
                    <input type="number" min="2020" max={new Date().getFullYear()} value={exportYear} onChange={(e) => setExportYear(e.target.value)} className="flex-1 px-3 py-2 border rounded-lg text-sm" />
                    <Button size="sm" onClick={() => exportToExcel("year")}>Yukla</Button>
                  </div>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        )}
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: "Jami", value: stats.total, icon: ClipboardList, color: "text-primary", bg: "bg-primary/10" },
          { label: "Kutilmoqda", value: stats.pending, icon: Clock, color: "text-yellow-600", bg: "bg-yellow-50" },
          { label: "Tasdiqlangan", value: stats.confirmed, icon: CheckCircle2, color: "text-blue-600", bg: "bg-blue-50" },
          { label: "Yetkazildi", value: stats.delivered, icon: ShoppingBag, color: "text-green-600", bg: "bg-green-50" },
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

      {/* Status Tabs */}
      <div className="flex gap-1.5 flex-wrap">
        {STATUS_TABS.map(({ key, label }) => {
          const count = key === "all" ? orders.length : orders.filter((o: any) => o.status === key).length;
          return (
            <button key={key} onClick={() => setActiveTab(key)} className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all flex items-center gap-1.5 ${activeTab === key ? "bg-primary text-primary-foreground shadow-sm" : "bg-muted text-muted-foreground hover:bg-muted/80"}`}>
              {label} {count > 0 && <span className={`text-xs rounded-full px-1.5 py-0.5 font-bold ${activeTab === key ? "bg-white/20" : "bg-background"}`}>{count}</span>}
            </button>
          );
        })}
      </div>

      {/* Orders List Logic */}
      {isLoading ? (
        <div className="flex justify-center py-16"><div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" /></div>
      ) : displayed.length === 0 ? (
        <div className="text-center py-16 text-muted-foreground">
          <Package className="w-14 h-14 mx-auto mb-3 opacity-30" />
          <p className="font-medium">Buyurtmalar topilmadi</p>
          <p className="text-sm mt-1">Bu holat bo'yicha buyurtmalar yo'q</p>
        </div>
      ) : ( // <--- MANA SHU ":" BELGISI QOLIB KETGAN EDI
        <div className="space-y-4">
          {displayed.map((order: any) => (
            <Card key={order.id} className="overflow-hidden shadow-sm">
              <CardContent className="p-0">
                {/* Order header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3 border-b bg-muted/40">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1.5 text-primary font-mono font-bold text-sm">
                      <Hash className="w-3.5 h-3.5" />{order.order_number}
                    </div>
                    <Badge className={`${STATUS_BADGE[order.status]} border text-xs font-medium`}>
                      {STATUS_LABEL[order.status] || order.status}
                    </Badge>
                    <span className="text-xs text-muted-foreground">
                      {format(new Date(order.created_at), "dd.MM.yyyy HH:mm")}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 self-start sm:self-auto">
                    {(user?.role === "pharmacist" || user?.role === "factory_owner") && order.status !== "delivered" && order.status !== "cancelled" && (
                      <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => { setEditingOrder(order); setNewStatus(order.status); }}>
                        <Edit2 className="w-3 h-3 mr-1" /> Tahrirlash
                      </Button>
                    )}
                    {order.status === "pending" && (
                      <Button size="sm" variant="outline" className="h-7 text-xs text-red-600 border-red-200 hover:bg-red-50" onClick={() => cancelMutation.mutate(order.id)} disabled={cancelMutation.isPending}>
                        <Ban className="w-3 h-3 mr-1" /> Bekor qilish
                      </Button>
                    )}
                  </div>
                </div>

                {/* Items table header */}
                {(order.items || []).length > 0 && (
                  <div className="hidden sm:grid grid-cols-[1fr_auto_auto_auto] gap-x-6 px-4 py-2 bg-muted/20 border-b text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    <span>Dori nomi</span>
                    <span className="text-center">Miqdori</span>
                    <span className="text-right">Birlik narxi</span>
                    <span className="text-right">Jami narxi</span>
                  </div>
                )}

                {/* Items */}
                <div className="divide-y">
                  {(order.items || []).map((item: any) => (
                    <div key={item.id} className="px-4 py-3">
                      {/* Mobile layout */}
                      <div className="sm:hidden space-y-1.5">
                        <div className="flex items-start gap-2">
                          <div className="w-6 h-6 rounded bg-primary/10 flex items-center justify-center flex-shrink-0 mt-0.5"><Package className="w-3.5 h-3.5 text-primary" /></div>
                          <p className="font-semibold text-sm leading-snug">{item.product_name || "—"}</p>
                        </div>
                        <div className="ml-8 grid grid-cols-3 gap-2 text-xs">
                          <div><p className="text-muted-foreground">Miqdori</p><p className="font-semibold">{item.quantity} {item.product_unit}</p></div>
                          <div><p className="text-muted-foreground">Birlik narxi</p><p className="font-semibold">{fmtFull(Number(item.unit_price))} so'm</p></div>
                          <div><p className="text-muted-foreground">Jami</p><p className="font-bold text-primary">{fmtFull(Number(item.total_price))} so'm</p></div>
                        </div>
                      </div>

                      {/* Desktop layout */}
                      <div className="hidden sm:grid grid-cols-[1fr_auto_auto_auto] gap-x-6 items-center">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0"><Package className="w-3.5 h-3.5 text-primary" /></div>
                          <div className="min-w-0">
                            <p className="font-semibold text-sm leading-snug">{item.product_name || "—"}</p>
                            <p className="text-xs text-muted-foreground">{item.product_unit}</p>
                          </div>
                        </div>
                        <div className="text-center"><p className="font-bold text-sm tabular-nums">{item.quantity}</p><p className="text-xs text-muted-foreground">{item.product_unit}</p></div>
                        <div className="text-right"><p className="text-sm tabular-nums font-medium">{fmtFull(Number(item.unit_price))}</p><p className="text-xs text-muted-foreground">so'm</p></div>
                        <div className="text-right min-w-[100px]"><p className="font-bold text-sm tabular-nums text-primary">{fmtFull(Number(item.total_price))}</p><p className="text-xs text-muted-foreground">so'm</p></div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Footer */}
                <div className="px-4 py-3 border-t bg-muted/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex flex-col gap-1 text-xs text-muted-foreground">
                    {order.notes && <span className="flex items-center gap-1"><StickyNote className="w-3.5 h-3.5" /><span className="italic">"{order.notes}"</span></span>}
                    {(order.items || []).length > 0 && <span>{(order.items || []).length} xil mahsulot</span>}
                  </div>
                  <div className="flex items-center gap-2 self-end sm:self-auto">
                    <span className="text-xs text-muted-foreground">Buyurtma jami:</span>
                    <span className="font-bold text-lg text-primary tabular-nums">{fmtFull(Number(order.total_amount))} so'm</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Edit Status Dialog */}
      <Dialog open={!!editingOrder} onOpenChange={(open) => !open && setEditingOrder(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Holat o'zgartirish - {editingOrder?.order_number}</DialogTitle></DialogHeader>
          <div className="space-y-4 py-4">
            <div>
              <label className="text-sm font-medium mb-2 block">Yangi holat</label>
              <Select value={newStatus} onValueChange={setNewStatus}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="pending">Kutilmoqda</SelectItem>
                  <SelectItem value="confirmed">Tasdiqlangan</SelectItem>
                  <SelectItem value="shipped">Yetkazilmoqda</SelectItem>
                  <SelectItem value="delivered">Yetkazildi</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex gap-2 justify-end">
              <Button variant="outline" onClick={() => setEditingOrder(null)}>Bekor qilish</Button>
              <Button onClick={() => editingOrder && newStatus && updateStatusMutation.mutate({ id: editingOrder.id, status: newStatus })} disabled={updateStatusMutation.isPending || !newStatus}>
                {updateStatusMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />} Saqlash
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Orders;
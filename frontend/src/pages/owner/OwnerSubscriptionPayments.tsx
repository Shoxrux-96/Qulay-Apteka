import { useEffect, useState, useMemo } from "react";
import { fmtPrice } from "@/lib/utils";
import { api } from "@/lib/api";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import {
  Plus, Search, Building2, Factory as FactoryIcon,
  CheckCircle, AlertTriangle, RefreshCw, CreditCard,
  Calendar, Trash2, FileSpreadsheet,
} from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────

interface PaymentRow {
  id: string;
  entity_name: string | null;
  entity_type: "pharmacy" | "factory" | null;
  inn: string | null;
  tariff_name: string | null;
  amount: number;
  payment_method: string;
  period_start: string | null;
  period_end: string | null;
  created_at: string;
}

interface SearchEntity {
  id: string;
  name: string;
  entity_type: "pharmacy" | "factory";
  inn: string | null;
  tariff_plan_id: string | null;
  tariff: { id: string; name: string; price: number; duration_days: number } | null;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const fmtDate = (d: string | null) =>
  d ? new Date(d).toLocaleDateString("uz-UZ") : "—";

const fmtDateTime = (d: string) =>
  new Date(d).toLocaleString("uz-UZ", { dateStyle: "short", timeStyle: "short" });

const isActive = (row: PaymentRow) =>
  !!row.period_end && new Date(row.period_end) > new Date();

const METHOD_LABELS: Record<string, string> = {
  cash: "Naqd", click: "Click", payme: "Payme", card: "Karta",
};

// ─── Excel export ─────────────────────────────────────────────────────────────

const exportToExcel = (rows: PaymentRow[]) => {
  const headers = ["Tur", "Nomi", "INN", "Tarif reja", "Narxi (so'm)",
    "Obuna boshlanishi", "Obuna tugashi", "Holati", "To'lov usuli", "Sana"];
  const csv = [
    headers.join(";"),
    ...rows.map((r) => [
      r.entity_type === "factory" ? "Zavod" : "Dorixona",
      r.entity_name ?? "",
      r.inn ?? "",
      r.tariff_name ?? "",
      r.amount,
      r.period_start ? new Date(r.period_start).toLocaleDateString("uz-UZ") : "",
      r.period_end ? new Date(r.period_end).toLocaleDateString("uz-UZ") : "",
      isActive(r) ? "Faol" : "Nofaol",
      METHOD_LABELS[r.payment_method] ?? r.payment_method,
      fmtDateTime(r.created_at),
    ].join(";")),
  ];
  const blob = new Blob(["\uFEFF" + csv.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `tolovlar_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
};

// ─── Component ────────────────────────────────────────────────────────────────

const OwnerSubscriptionPayments = () => {
  const { toast } = useToast();

  // Payments (main table)
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [loading, setLoading] = useState(true);

  // Entities for search (pharmacies + factories)
  const [entities, setEntities] = useState<SearchEntity[]>([]);

  // Add-payment modal
  const [modalOpen, setModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedEntity, setSelectedEntity] = useState<SearchEntity | null>(null);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("click");
  const [periodStart, setPeriodStart] = useState("");
  const [periodEnd, setPeriodEnd] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  // ── Data fetching ──────────────────────────────────────────────────────────

  const fetchPayments = async () => {
    setLoading(true);
    try {
      const data = await api.get<PaymentRow[]>("/payments?limit=500");
      setPayments(data ?? []);
    } catch (e: any) {
      toast({ title: "Xatolik", description: e.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const fetchEntities = async () => {
    try {
      const [pharmSubs, factories, tariffList] = await Promise.all([
        api.get<any[]>("/pharmacies/subscriptions").catch(() => []),
        api.get<any[]>("/factories?limit=500").catch(() => []),
        api.get<any[]>("/tariffs?limit=100").catch(() => []),
      ]);
      const tariffMap: Record<string, any> = {};
      (tariffList ?? []).forEach((t) => { tariffMap[t.id] = t; });

      const pharmEntities: SearchEntity[] = (pharmSubs ?? []).map((p) => ({
        id: p.id,
        name: p.name,
        entity_type: "pharmacy" as const,
        inn: p.inn ?? null,
        tariff_plan_id: p.tariff_plan_id ?? null,
        tariff: p.tariff ?? null,
      }));
      const factEntities: SearchEntity[] = (factories ?? []).map((f) => ({
        id: f.id,
        name: f.name,
        entity_type: "factory" as const,
        inn: f.inn ?? null,
        tariff_plan_id: f.tariff_plan_id ?? null,
        tariff: f.tariff_plan_id ? (tariffMap[f.tariff_plan_id] ?? null) : null,
      }));
      setEntities([...pharmEntities, ...factEntities]);
    } catch { /* silent */ }
  };

  useEffect(() => {
    fetchPayments();
    fetchEntities();
  }, []);

  // ── Search ────────────────────────────────────────────────────────────────

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return entities.filter((e) => e.name.toLowerCase().includes(q)).slice(0, 8);
  }, [searchQuery, entities]);

  // ── Modal ─────────────────────────────────────────────────────────────────

  const openModal = () => {
    setSelectedEntity(null);
    setSearchQuery("");
    setAmount("");
    setMethod("click");
    setPeriodStart("");
    setPeriodEnd("");
    setNotes("");
    setModalOpen(true);
  };

  const handleSelectEntity = (entity: SearchEntity) => {
    setSelectedEntity(entity);
    setSearchQuery(entity.name);
    if (entity.tariff?.price) setAmount(String(entity.tariff.price));
    const today = new Date();
    setPeriodStart(today.toISOString().slice(0, 10));
    if (entity.tariff?.duration_days) {
      const end = new Date(today);
      end.setDate(end.getDate() + entity.tariff.duration_days);
      setPeriodEnd(end.toISOString().slice(0, 10));
    } else {
      setPeriodEnd("");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEntity) {
      toast({ title: "Xatolik", description: "Dorixona yoki zavod tanlang", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const payload: Record<string, any> = {
        amount: parseFloat(amount) || 0,
        payment_method: method,
        period_start: periodStart || null,
        period_end: periodEnd || null,
        notes: notes || null,
      };
      if (selectedEntity.entity_type === "pharmacy") payload.pharmacy_id = selectedEntity.id;
      else payload.factory_id = selectedEntity.id;

      const newPay = await api.post<PaymentRow>("/payments", payload);
      setPayments((prev) => [newPay, ...prev]);
      toast({ title: "To'lov qo'shildi", description: `${selectedEntity.name} uchun to'lov saqlandi` });
      setModalOpen(false);
    } catch (e: any) {
      toast({ title: "Xatolik", description: e.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Bu to'lovni o'chirishni tasdiqlaysizmi?")) return;
    try {
      await api.delete(`/payments/${id}`);
      setPayments((prev) => prev.filter((p) => p.id !== id));
      toast({ title: "O'chirildi" });
    } catch (e: any) {
      toast({ title: "Xatolik", description: e.message, variant: "destructive" });
    }
  };

  // ─── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Obuna to'lovlari</h1>
          <p className="page-description">To'lov qo'shilgan dorixona va zavodlar ro'yxati</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Button variant="outline" onClick={() => exportToExcel(payments)} className="gap-2">
            <FileSpreadsheet className="w-4 h-4" /> Excel
          </Button>
          <Button variant="outline" onClick={fetchPayments} className="gap-2">
            <RefreshCw className="w-4 h-4" />
          </Button>
          <Button onClick={openModal} className="gap-2">
            <Plus className="w-4 h-4" /> To'lov qo'shish
          </Button>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-border bg-card overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Tur</TableHead>
              <TableHead>Nomi</TableHead>
              <TableHead>INN</TableHead>
              <TableHead>Tarif reja</TableHead>
              <TableHead>Narxi</TableHead>
              <TableHead>Obuna boshlanishi</TableHead>
              <TableHead>Obuna tugashi</TableHead>
              <TableHead>Holati</TableHead>
              <TableHead>To'lov usuli</TableHead>
              <TableHead>Sana</TableHead>
              <TableHead className="w-[50px]"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={11} className="text-center py-12 text-muted-foreground">
                  Yuklanmoqda...
                </TableCell>
              </TableRow>
            ) : payments.length === 0 ? (
              <TableRow>
                <TableCell colSpan={11} className="text-center py-12 text-muted-foreground">
                  <CreditCard className="w-8 h-8 mx-auto mb-2 opacity-30" />
                  Hali to'lovlar yo'q
                </TableCell>
              </TableRow>
            ) : payments.map((pay) => {
              const active = isActive(pay);
              const expiringSoon = active && pay.period_end &&
                (new Date(pay.period_end).getTime() - Date.now()) / 86400000 <= 7;
              return (
                <TableRow key={pay.id}>
                  {/* Tur */}
                  <TableCell>
                    {pay.entity_type === "factory" ? (
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <FactoryIcon className="w-4 h-4 shrink-0" /> Zavod
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Building2 className="w-4 h-4 shrink-0" /> Dorixona
                      </div>
                    )}
                  </TableCell>

                  {/* Nomi */}
                  <TableCell className="font-medium">{pay.entity_name ?? "—"}</TableCell>

                  {/* INN */}
                  <TableCell>
                    {pay.inn
                      ? <code className="text-xs font-mono bg-muted px-1.5 py-0.5 rounded">{pay.inn}</code>
                      : <span className="text-muted-foreground text-sm">—</span>}
                  </TableCell>

                  {/* Tarif reja */}
                  <TableCell>
                    {pay.tariff_name
                      ? <Badge variant="outline">{pay.tariff_name}</Badge>
                      : <span className="text-muted-foreground text-sm">—</span>}
                  </TableCell>

                  {/* Narxi */}
                  <TableCell className="font-medium tabular-nums">
                    {fmtPrice(Number(pay.amount))} so'm
                  </TableCell>

                  {/* Obuna boshlanishi */}
                  <TableCell className="text-sm">{fmtDate(pay.period_start)}</TableCell>

                  {/* Obuna tugashi */}
                  <TableCell className="text-sm">
                    {pay.period_end ? (
                      <span className={expiringSoon ? "text-orange-600 font-medium" : ""}>
                        {fmtDate(pay.period_end)}
                      </span>
                    ) : "—"}
                  </TableCell>

                  {/* Holati */}
                  <TableCell>
                    {pay.period_end ? (
                      active ? (
                        <Badge className="bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400 border-0 gap-1">
                          <CheckCircle className="w-3 h-3" /> Faol
                        </Badge>
                      ) : (
                        <Badge variant="secondary" className="gap-1">
                          <AlertTriangle className="w-3 h-3" /> Muddati tugagan
                        </Badge>
                      )
                    ) : (
                      <span className="text-muted-foreground text-sm">—</span>
                    )}
                  </TableCell>

                  {/* To'lov usuli */}
                  <TableCell>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium
                      ${pay.payment_method === "click"
                        ? "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300"
                        : pay.payment_method === "payme"
                        ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
                        : "bg-muted text-muted-foreground"}`}>
                      {METHOD_LABELS[pay.payment_method] ?? pay.payment_method}
                    </span>
                  </TableCell>

                  {/* Sana */}
                  <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                    {fmtDateTime(pay.created_at)}
                  </TableCell>

                  {/* O'chirish */}
                  <TableCell>
                    <Button
                      size="icon" variant="ghost"
                      className="h-8 w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                      onClick={() => handleDelete(pay.id)}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {/* ── Add Payment Modal ───────────────────────────────────────────────── */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CreditCard className="w-5 h-5" /> Yangi to'lov qo'shish
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Search */}
            <div className="space-y-2">
              <Label>Dorixona yoki zavod *</Label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  className="pl-9"
                  placeholder="Nom bo'yicha izlang..."
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    if (selectedEntity && e.target.value !== selectedEntity.name)
                      setSelectedEntity(null);
                  }}
                  autoComplete="off"
                />
              </div>

              {searchQuery && !selectedEntity && searchResults.length > 0 && (
                <div className="border rounded-lg overflow-hidden shadow-sm bg-card">
                  {searchResults.map((entity) => (
                    <button
                      key={entity.id}
                      type="button"
                      className="w-full flex items-center gap-3 px-3 py-2.5 text-sm hover:bg-accent transition-colors text-left border-b last:border-0"
                      onClick={() => handleSelectEntity(entity)}
                    >
                      {entity.entity_type === "factory"
                        ? <FactoryIcon className="w-4 h-4 text-muted-foreground shrink-0" />
                        : <Building2 className="w-4 h-4 text-muted-foreground shrink-0" />}
                      <div className="flex-1 min-w-0">
                        <p className="font-medium truncate">{entity.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {entity.entity_type === "factory" ? "Zavod" : "Dorixona"}
                          {entity.tariff?.name && ` · ${entity.tariff.name}`}
                          {entity.inn && ` · ${entity.inn}`}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {searchQuery && !selectedEntity && searchResults.length === 0 && (
                <p className="text-xs text-muted-foreground px-1">Natija topilmadi</p>
              )}

              {selectedEntity && (
                <div className="flex items-center gap-2 rounded-lg bg-accent px-3 py-2">
                  {selectedEntity.entity_type === "factory"
                    ? <FactoryIcon className="w-4 h-4 text-primary shrink-0" />
                    : <Building2 className="w-4 h-4 text-primary shrink-0" />}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold truncate">{selectedEntity.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {selectedEntity.entity_type === "factory" ? "Zavod" : "Dorixona"}
                      {selectedEntity.tariff?.name && ` · ${selectedEntity.tariff.name}`}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="text-xs text-muted-foreground hover:text-foreground"
                    onClick={() => { setSelectedEntity(null); setSearchQuery(""); }}
                  >✕</button>
                </div>
              )}
            </div>

            {/* Amount */}
            <div className="space-y-2">
              <Label>Summa (so'm) *</Label>
              <Input
                type="number" min={0} step={1000}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="300 000"
                required
              />
            </div>

            {/* Method */}
            <div className="space-y-2">
              <Label>To'lov usuli *</Label>
              <Select value={method} onValueChange={setMethod}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="click">Click</SelectItem>
                  <SelectItem value="payme">Payme</SelectItem>
                  <SelectItem value="cash">Naqd</SelectItem>
                  <SelectItem value="card">Karta</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Period */}
            <div className="space-y-2">
              <Label className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5" /> Obuna davri
              </Label>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground">Boshlanishi</p>
                  <Input type="date" value={periodStart} onChange={(e) => setPeriodStart(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground">Tugashi</p>
                  <Input type="date" value={periodEnd} onChange={(e) => setPeriodEnd(e.target.value)} />
                </div>
              </div>
            </div>

            {/* Notes */}
            <div className="space-y-2">
              <Label>Izoh</Label>
              <Input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ixtiyoriy izoh..."
              />
            </div>

            <div className="flex gap-2 pt-1">
              <Button type="submit" className="flex-1" disabled={saving || !selectedEntity || !amount}>
                {saving ? "Saqlanmoqda..." : "Saqlash"}
              </Button>
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Bekor</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default OwnerSubscriptionPayments;

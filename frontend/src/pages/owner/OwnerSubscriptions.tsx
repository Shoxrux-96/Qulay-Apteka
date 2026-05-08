import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Pencil, RefreshCw, AlertTriangle, CheckCircle } from "lucide-react";

interface SubscriptionRow {
  id: string;
  name: string;
  inn: string | null;
  is_active: boolean;
  tariff_plan_id: string | null;
  subscription_start: string | null;
  subscription_end: string | null;
  days_left: number | null;
  tariff: { id: string; name: string; price: number; duration_days: number } | null;
}

const fmtDate = (d: string | null) =>
  d ? new Date(d).toLocaleDateString("uz-UZ") : "—";

const OwnerSubscriptions = () => {
  const [rows, setRows] = useState<SubscriptionRow[]>([]);
  const [tariffs, setTariffs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [editRow, setEditRow] = useState<SubscriptionRow | null>(null);
  const [form, setForm] = useState({
    tariff_plan_id: "",
    subscription_start: "",
    subscription_end: "",
    inn: "",
    is_active: true,
  });
  const { toast } = useToast();

  const fetchData = async () => {
    setLoading(true);
    try {
      const [subs, tariffList] = await Promise.all([
        api.get<SubscriptionRow[]>("/pharmacies/subscriptions"),
        api.get<any[]>("/tariffs?limit=100"),
      ]);
      setRows(subs ?? []);
      setTariffs(tariffList ?? []);
    } catch (e: any) {
      toast({ title: "Xatolik", description: e.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  const openEdit = (row: SubscriptionRow) => {
    setEditRow(row);
    setForm({
      tariff_plan_id: row.tariff_plan_id ?? "",
      subscription_start: row.subscription_start
        ? new Date(row.subscription_start).toISOString().slice(0, 10)
        : "",
      subscription_end: row.subscription_end
        ? new Date(row.subscription_end).toISOString().slice(0, 10)
        : "",
      inn: row.inn ?? "",
      is_active: row.is_active,
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editRow) return;
    try {
      await api.patch(`/pharmacies/${editRow.id}`, {
        tariff_plan_id: form.tariff_plan_id || null,
        subscription_start: form.subscription_start || null,
        subscription_end: form.subscription_end || null,
        inn: form.inn || null,
        is_active: form.is_active,
      });
      toast({ title: "Obuna yangilandi" });
      setEditRow(null);
      fetchData();
    } catch (e: any) {
      toast({ title: "Xatolik", description: e.message, variant: "destructive" });
    }
  };

  const isSubscriptionActive = (row: SubscriptionRow) => {
    if (!row.is_active) return false;
    if (row.days_left === null) return row.is_active;
    return row.days_left > 0;
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Dorixonalar obunasi</h1>
          <p className="page-description">Barcha dorixonalarning obuna va to'lov holati</p>
        </div>
        <Button variant="outline" onClick={fetchData} className="gap-2">
          <RefreshCw className="w-4 h-4" /> Yangilash
        </Button>
      </div>

      <div className="rounded-xl border border-border bg-card overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Dorixona</TableHead>
              <TableHead>INN</TableHead>
              <TableHead>Tarif reja</TableHead>
              <TableHead>Narxi</TableHead>
              <TableHead>Obuna boshlanishi</TableHead>
              <TableHead>Obuna tugashi</TableHead>
              <TableHead>Holati</TableHead>
              <TableHead>To'lov usullari</TableHead>
              <TableHead className="w-[80px]">Amallar</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={9} className="text-center py-10 text-muted-foreground">
                  Yuklanmoqda...
                </TableCell>
              </TableRow>
            ) : rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="text-center py-10 text-muted-foreground">
                  Dorixonalar topilmadi
                </TableCell>
              </TableRow>
            ) : rows.map((row) => {
              const active = isSubscriptionActive(row);
              const expiringSoon = active && row.days_left !== null && row.days_left <= 7;
              return (
                <TableRow key={row.id}>
                  {/* Dorixona */}
                  <TableCell className="font-medium">{row.name}</TableCell>

                  {/* INN */}
                  <TableCell>
                    {row.inn
                      ? <code className="text-xs font-mono bg-muted px-1.5 py-0.5 rounded">{row.inn}</code>
                      : <span className="text-muted-foreground">—</span>}
                  </TableCell>

                  {/* Tarif reja */}
                  <TableCell>
                    {row.tariff
                      ? <span className="font-medium">{row.tariff.name}</span>
                      : <span className="text-muted-foreground">—</span>}
                  </TableCell>

                  {/* Narxi */}
                  <TableCell>
                    {row.tariff
                      ? `${Number(row.tariff.price || 0).toLocaleString()} so'm`
                      : <span className="text-muted-foreground">—</span>}
                  </TableCell>

                  {/* Obuna boshlanishi */}
                  <TableCell className="text-sm">{fmtDate(row.subscription_start)}</TableCell>

                  {/* Obuna tugashi */}
                  <TableCell className="text-sm">
                    {row.subscription_end ? (
                      <span className={expiringSoon ? "text-orange-600 font-medium" : ""}>
                        {fmtDate(row.subscription_end)}
                        {expiringSoon && ` (${row.days_left} kun)`}
                      </span>
                    ) : "—"}
                  </TableCell>

                  {/* Holati */}
                  <TableCell>
                    {active ? (
                      <Badge className="bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400 border-0 gap-1">
                        <CheckCircle className="w-3 h-3" /> Faol
                      </Badge>
                    ) : (
                      <Badge variant="secondary" className="gap-1">
                        <AlertTriangle className="w-3 h-3" /> Nofaol
                      </Badge>
                    )}
                  </TableCell>

                  {/* To'lov usullari */}
                  <TableCell>
                    <div className="flex gap-1">
                      <span className="text-xs bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300 px-2 py-0.5 rounded-full font-medium">
                        Click
                      </span>
                      <span className="text-xs bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300 px-2 py-0.5 rounded-full font-medium">
                        Payme
                      </span>
                    </div>
                  </TableCell>

                  {/* Amallar */}
                  <TableCell>
                    <Button size="icon" variant="ghost" onClick={() => openEdit(row)}>
                      <Pencil className="w-4 h-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {/* Edit subscription dialog */}
      <Dialog open={!!editRow} onOpenChange={(open) => !open && setEditRow(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Obunani tahrirlash — {editRow?.name}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="space-y-2">
              <Label>Tarif reja</Label>
              <Select
                value={form.tariff_plan_id}
                onValueChange={(v) => setForm((f) => ({ ...f, tariff_plan_id: v }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Tanlang" />
                </SelectTrigger>
                <SelectContent>
                  {tariffs.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.name} — {Number(t.price).toLocaleString()} so'm
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Boshlanish sanasi</Label>
                <Input
                  type="date"
                  value={form.subscription_start}
                  onChange={(e) => setForm((f) => ({ ...f, subscription_start: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label>Tugash sanasi</Label>
                <Input
                  type="date"
                  value={form.subscription_end}
                  onChange={(e) => setForm((f) => ({ ...f, subscription_end: e.target.value }))}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>INN (payment code)</Label>
              <Input
                value={form.inn}
                onChange={(e) => setForm((f) => ({ ...f, inn: e.target.value }))}
                placeholder="Masalan: QULAY-001"
              />
            </div>

            <div className="space-y-2">
              <Label>Holati</Label>
              <Select
                value={form.is_active ? "active" : "inactive"}
                onValueChange={(v) => setForm((f) => ({ ...f, is_active: v === "active" }))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Faol</SelectItem>
                  <SelectItem value="inactive">Nofaol</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex gap-2 pt-2">
              <Button type="submit" className="flex-1">Saqlash</Button>
              <Button type="button" variant="outline" onClick={() => setEditRow(null)}>
                Bekor
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default OwnerSubscriptions;

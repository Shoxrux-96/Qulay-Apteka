import { useEffect, useState } from "react";
import { fmtPrice } from "@/lib/utils";
import { api } from "@/lib/api";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Plus } from "lucide-react";

const statusColors: Record<string, string> = {
  pending: "secondary",
  completed: "default",
  failed: "destructive",
};

const PaymentManagement = () => {
  const [payments, setPayments] = useState<any[]>([]);
  const [pharmacies, setPharmacies] = useState<any[]>([]);
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [newPayment, setNewPayment] = useState({
    pharmacy_id: "", amount: 0, payment_method: "naqd", payment_provider: "", notes: "",
  });
  const { toast } = useToast();

  const fetchPayments = async () => {
    try {
      const data = await api.get<any[]>("/payments?limit=500");
      setPayments(data ?? []);
    } catch { /* silent */ }
  };

  const fetchPharmacies = async () => {
    try {
      const data = await api.get<any[]>("/pharmacies?limit=200");
      setPharmacies(data ?? []);
    } catch { /* silent */ }
  };

  useEffect(() => { fetchPayments(); fetchPharmacies(); }, []);

  const updateStatus = async (id: string, status: string) => {
    try {
      await api.patch(`/payments/${id}`, { status });
      if (status === "completed") {
        toast({ title: "To'lov tasdiqlandi" });
      }
      fetchPayments();
    } catch (e: any) {
      toast({ title: "Xatolik", description: e.message, variant: "destructive" });
    }
  };

  const handleAddPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post("/payments", {
        ...newPayment,
        payment_provider: newPayment.payment_provider || null,
        status: "pending",
      });
      toast({ title: "To'lov qo'shildi" });
      setAddDialogOpen(false);
      setNewPayment({ pharmacy_id: "", amount: 0, payment_method: "naqd", payment_provider: "", notes: "" });
      fetchPayments();
    } catch (e: any) {
      toast({ title: "Xatolik", description: e.message, variant: "destructive" });
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <h1 className="page-title">To'lovlar</h1>
          <p className="page-description">Dorixonalar to'lovlarini boshqaring. To'lov tasdiqlanganda obuna avtomatik faollashadi.</p>
        </div>
        <Button onClick={() => setAddDialogOpen(true)}>
          <Plus className="w-4 h-4 mr-2" /> To'lov qo'shish
        </Button>
      </div>

      <div className="rounded-xl border border-border bg-card overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Dorixona</TableHead>
              <TableHead>Summa</TableHead>
              <TableHead>Usul</TableHead>
              <TableHead>Provayder</TableHead>
              <TableHead>Davr</TableHead>
              <TableHead>Holati</TableHead>
              <TableHead>Sana</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {payments.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                  To'lovlar topilmadi
                </TableCell>
              </TableRow>
            ) : payments.map((p) => (
              <TableRow key={p.id}>
                <TableCell className="font-medium">{p.pharmacies?.name || "—"}</TableCell>
                <TableCell>{fmtPrice(Number(p.amount))} so'm</TableCell>
                <TableCell className="capitalize">{p.payment_method}</TableCell>
                <TableCell className="capitalize">{p.payment_provider || "—"}</TableCell>
                <TableCell className="text-sm">
                  {p.period_start && p.period_end
                    ? `${new Date(p.period_start).toLocaleDateString("uz-UZ")} — ${new Date(p.period_end).toLocaleDateString("uz-UZ")}`
                    : "—"}
                </TableCell>
                <TableCell>
                  <Select value={p.status} onValueChange={(v) => updateStatus(p.id, v)}>
                    <SelectTrigger className="w-[130px] h-8">
                      <Badge variant={statusColors[p.status] as any}>
                        {p.status === "completed" ? "To'langan" : p.status === "pending" ? "Kutilmoqda" : "Bekor"}
                      </Badge>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="pending">Kutilmoqda</SelectItem>
                      <SelectItem value="completed">To'langan</SelectItem>
                      <SelectItem value="failed">Bekor qilingan</SelectItem>
                    </SelectContent>
                  </Select>
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {new Date(p.created_at).toLocaleDateString("uz-UZ")}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Add Payment Dialog */}
      <Dialog open={addDialogOpen} onOpenChange={setAddDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Yangi to'lov qo'shish</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleAddPayment} className="space-y-4">
            <div className="space-y-2">
              <Label>Dorixona *</Label>
              <Select value={newPayment.pharmacy_id} onValueChange={(v) => setNewPayment(p => ({ ...p, pharmacy_id: v }))}>
                <SelectTrigger><SelectValue placeholder="Tanlang" /></SelectTrigger>
                <SelectContent>
                  {pharmacies.map(ph => (
                    <SelectItem key={ph.id} value={ph.id}>{ph.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Summa (so'm) *</Label>
              <Input type="number" value={newPayment.amount} onChange={(e) => setNewPayment(p => ({ ...p, amount: +e.target.value }))} required />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>To'lov usuli</Label>
                <Select value={newPayment.payment_method} onValueChange={(v) => setNewPayment(p => ({ ...p, payment_method: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="naqd">Naqd</SelectItem>
                    <SelectItem value="karta">Karta</SelectItem>
                    <SelectItem value="click">Click</SelectItem>
                    <SelectItem value="payme">Payme</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Provayder</Label>
                <Input value={newPayment.payment_provider} onChange={(e) => setNewPayment(p => ({ ...p, payment_provider: e.target.value }))} placeholder="Click, Payme..." />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Izoh</Label>
              <Input value={newPayment.notes} onChange={(e) => setNewPayment(p => ({ ...p, notes: e.target.value }))} />
            </div>
            <Button type="submit" className="w-full" disabled={!newPayment.pharmacy_id || !newPayment.amount}>
              Qo'shish (kutilmoqda holati)
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default PaymentManagement;

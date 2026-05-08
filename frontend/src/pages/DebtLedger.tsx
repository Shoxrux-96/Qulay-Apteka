import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { api } from "@/lib/api";
import { fmtMoney, fmtFull } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Search, Plus, BookOpen, Trash2, DollarSign, Download } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Pagination, PaginationContent, PaginationItem, PaginationLink, PaginationNext, PaginationPrevious } from "@/components/ui/pagination";
import * as XLSX from "xlsx";

const PAGE_SIZES = [50, 100];

const DebtLedger = () => {
  const { toast } = useToast();
  const { user } = useAuth();
  const [debts, setDebts] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    customer_name: "",
    customer_phone: "",
    amount: "",
    description: "",
    due_date: "",
  });
  const [paymentDialog, setPaymentDialog] = useState(false);
  const [paymentForm, setPaymentForm] = useState({ debtId: "", amount: "" });
  const [selectedDebt, setSelectedDebt] = useState<any>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);

  useEffect(() => {
    if (user) fetchDebts();
  }, [user?.pharmacy_id, user?.branch_id, user?.role]);

  const fetchDebts = async () => {
    try {
      let q = "?limit=500";
      if (user?.branch_id) q += `&branch_id=${user.branch_id}`;
      else if (user?.pharmacy_id) q += `&pharmacy_id=${user.pharmacy_id}`;
      const data = await api.get<any[]>(`/debts${q}`);
      setDebts(data ?? []);
    } catch {
      toast({ title: "Xatolik", description: "Qarzlarni yuklab bo'lmadi", variant: "destructive" });
    }
  };

  const filtered = debts.filter(
    (d) =>
      d.customer_name?.toLowerCase().includes(search.toLowerCase()) ||
      d.customer_phone?.includes(search)
  );

  const totalDebt = filtered
    .filter((d) => d.status === "unpaid" || d.status === "partial")
    .reduce((s, d) => s + Number(d.amount) - Number(d.paid_amount), 0);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  useEffect(() => { setPage(1); }, [search, pageSize]);

  const handleSubmit = async () => {
    if (!form.customer_name || !form.amount) return;
    try {
      await api.post("/debts", {
        customer_name: form.customer_name,
        customer_phone: form.customer_phone,
        amount: Number(form.amount),
        description: form.description,
        due_date: form.due_date || null,
        branch_id: user?.branch_id || null,
        pharmacy_id: user?.pharmacy_id || null,
      });
      toast({ title: "Qarz muvaffaqiyatli qo'shildi" });
      setForm({ customer_name: "", customer_phone: "", amount: "", description: "", due_date: "" });
      setOpen(false);
      fetchDebts();
    } catch (e: any) {
      toast({ title: "Xatolik", description: e.message, variant: "destructive" });
    }
  };

  const handlePayment = async () => {
    if (!paymentForm.amount || !selectedDebt) return;
    const paymentAmount = Number(paymentForm.amount);
    const newPaidAmount = Number(selectedDebt.paid_amount) + paymentAmount;
    const totalAmount = Number(selectedDebt.amount);
    const newStatus = newPaidAmount >= totalAmount ? "paid" : "partial";

    try {
      await api.patch("/debts/" + selectedDebt.id, { paid_amount: newPaidAmount, status: newStatus });

      setDebts((prev) =>
        prev.map((d) =>
          d.id === selectedDebt.id ? { ...d, paid_amount: newPaidAmount, status: newStatus } : d
        )
      );

      toast({ title: "To'lov muvaffaqiyatli qabul qilindi" });
      setPaymentDialog(false);
      setPaymentForm({ debtId: "", amount: "" });
      setSelectedDebt(null);
    } catch (e: any) {
      toast({ title: "Xatolik", description: e.message, variant: "destructive" });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.delete("/debts/" + id);
      setDebts((prev) => prev.filter((d) => d.id !== id));
      toast({ title: "Qarz o'chirildi" });
    } catch (e: any) {
      toast({ title: "Xatolik", description: e.message, variant: "destructive" });
    }
  };

  const exportToExcel = () => {
    const rows = filtered.map((d) => ({
      "Mijoz": d.customer_name,
      "Telefon": d.customer_phone || "",
      "Qarz summasi": Number(d.amount),
      "To'langan": Number(d.paid_amount),
      "Qoldiq": Number(d.amount) - Number(d.paid_amount),
      "Muddat": d.due_date ? new Date(d.due_date).toLocaleDateString("uz-UZ") : "",
      "Holat": d.status === "paid" ? "To'langan" : "To'lanmagan",
      "Sana": new Date(d.created_at).toLocaleDateString("uz-UZ"),
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Qarzlar");
    XLSX.writeFile(wb, `Qarz_daftar_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-display font-bold flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-primary" /> Qarz daftar
          </h1>
          <p className="text-sm text-muted-foreground">Mijozlar qarzlarini boshqarish</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={exportToExcel}>
            <Download className="w-4 h-4 mr-1" /> Excel
          </Button>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button><Plus className="w-4 h-4 mr-1" /> Qarz yozish</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Yangi qarz yozish</DialogTitle>
              </DialogHeader>
              <div className="space-y-3">
                <div>
                  <Label>Mijoz ismi *</Label>
                  <Input value={form.customer_name} onChange={(e) => setForm({ ...form, customer_name: e.target.value })} />
                </div>
                <div>
                  <Label>Telefon raqami</Label>
                  <Input value={form.customer_phone} onChange={(e) => setForm({ ...form, customer_phone: e.target.value })} placeholder="+998..." />
                </div>
                <div>
                  <Label>Qarz summasi *</Label>
                  <Input type="number" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
                </div>
                <div>
                  <Label>Izoh</Label>
                  <Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
                </div>
                <div>
                  <Label>To'lov muddati</Label>
                  <Input type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} />
                </div>
                <Button className="w-full" onClick={handleSubmit}>Saqlash</Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
        <div className="relative w-full sm:max-w-sm flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input placeholder="Mijoz ismi yoki telefon..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
        </div>
        <div className="flex items-center gap-3">
          <Select value={String(pageSize)} onValueChange={(v) => setPageSize(Number(v))}>
            <SelectTrigger className="w-28">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PAGE_SIZES.map((s) => (
                <SelectItem key={s} value={String(s)}>{s} qator</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Card className="px-4 py-2">
            <p className="text-sm text-muted-foreground">Jami qarz</p>
            <p className="text-lg font-display font-bold text-destructive">{fmtMoney(totalDebt)} so'm</p>
          </Card>
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Mijoz</TableHead>
              <TableHead>Telefon</TableHead>
              <TableHead>Qarz summasi</TableHead>
              <TableHead>To'langan</TableHead>
              <TableHead>Qoldiq</TableHead>
              <TableHead>Muddat</TableHead>
              <TableHead>Holat</TableHead>
              <TableHead>To'lov</TableHead>
              <TableHead>Amal</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {paginated.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="text-center py-8 text-muted-foreground">
                  Qarzlar topilmadi
                </TableCell>
              </TableRow>
            ) : (
              paginated.map((d) => {
                const remaining = Number(d.amount) - Number(d.paid_amount);
                return (
                  <TableRow key={d.id}>
                    <TableCell className="font-medium">{d.customer_name}</TableCell>
                    <TableCell className="text-muted-foreground">{d.customer_phone || "—"}</TableCell>
                    <TableCell>{fmtFull(Number(d.amount))} so'm</TableCell>
                    <TableCell className="text-primary">{fmtFull(Number(d.paid_amount))} so'm</TableCell>
                    <TableCell className="font-bold text-destructive">{fmtFull(remaining)} so'm</TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {d.due_date ? new Date(d.due_date).toLocaleDateString("uz-UZ") : "—"}
                    </TableCell>
                    <TableCell>
                      <Badge variant={
                        d.status === "paid" ? "default"
                        : d.status === "partial" ? "secondary"
                        : "destructive"
                      }>
                        {d.status === "paid" ? "To'langan"
                          : d.status === "partial" ? "Qisman"
                          : "To'lanmagan"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {d.status !== "paid" && (
                        <Dialog open={paymentDialog && selectedDebt?.id === d.id} onOpenChange={(open) => {
                          setPaymentDialog(open);
                          if (open) {
                            setSelectedDebt(d);
                            setPaymentForm({ debtId: d.id, amount: "" });
                          } else {
                            setSelectedDebt(null);
                          }
                        }}>
                          <DialogTrigger asChild>
                            <Button size="sm" variant="outline" onClick={() => setSelectedDebt(d)}>
                              <DollarSign className="w-4 h-4 mr-1" /> To'lov
                            </Button>
                          </DialogTrigger>
                          <DialogContent>
                            <DialogHeader>
                              <DialogTitle>{d.customer_name} - Qisman to'lov</DialogTitle>
                            </DialogHeader>
                            <div className="space-y-3">
                              <div>
                                <Label>Qarz summasi</Label>
                                <Input disabled value={fmtFull(Number(d.amount)) + " so'm"} />
                              </div>
                              <div>
                                <Label>To'langan summa</Label>
                                <Input disabled value={fmtFull(Number(d.paid_amount)) + " so'm"} />
                              </div>
                              <div>
                                <Label>Qoldiq</Label>
                                <Input disabled value={fmtFull(Number(d.amount) - Number(d.paid_amount)) + " so'm"} className="text-destructive font-bold" />
                              </div>
                              <div>
                                <Label>To'lash summasini kiriting *</Label>
                                <Input
                                  type="number"
                                  value={paymentForm.amount}
                                  onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })}
                                  placeholder="Summa kiriting"
                                  min="0"
                                  max={Number(d.amount) - Number(d.paid_amount)}
                                />
                              </div>
                              <Button className="w-full" onClick={handlePayment}>To'lashni saqlash</Button>
                            </div>
                          </DialogContent>
                        </Dialog>
                      )}
                    </TableCell>
                    <TableCell>
                      <Button size="sm" variant="ghost" onClick={() => handleDelete(d.id)}>
                        <Trash2 className="w-4 h-4 text-destructive" />
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            Jami: {filtered.length} ta qarz | Sahifa {page}/{totalPages}
          </p>
          <Pagination>
            <PaginationContent>
              <PaginationItem>
                <PaginationPrevious onClick={() => setPage((p) => Math.max(1, p - 1))} className={page <= 1 ? "pointer-events-none opacity-50" : "cursor-pointer"} />
              </PaginationItem>
              {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                let pageNum: number;
                if (totalPages <= 5) pageNum = i + 1;
                else if (page <= 3) pageNum = i + 1;
                else if (page >= totalPages - 2) pageNum = totalPages - 4 + i;
                else pageNum = page - 2 + i;
                return (
                  <PaginationItem key={pageNum}>
                    <PaginationLink isActive={pageNum === page} onClick={() => setPage(pageNum)} className="cursor-pointer">
                      {pageNum}
                    </PaginationLink>
                  </PaginationItem>
                );
              })}
              <PaginationItem>
                <PaginationNext onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className={page >= totalPages ? "pointer-events-none opacity-50" : "cursor-pointer"} />
              </PaginationItem>
            </PaginationContent>
          </Pagination>
        </div>
      )}
    </div>
  );
};

export default DebtLedger;

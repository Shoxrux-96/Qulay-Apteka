import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { fmtMoney, fmtPrice } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Search, Download, ChevronDown, ChevronRight } from "lucide-react";
import { Pagination, PaginationContent, PaginationItem, PaginationLink, PaginationNext, PaginationPrevious } from "@/components/ui/pagination";
import { format } from "date-fns";
import { useAuth } from "@/hooks/useAuth";
import * as XLSX from "xlsx";

const PAGE_SIZES = [50, 100];

const PAYMENT_LABEL: Record<string, string> = {
  naqd: "Naqd",
  karta: "Karta",
  qarz: "Qarz",
};

const STATUS_LABEL: Record<string, string> = {
  completed: "Tugallangan",
  refunded: "Qaytarilgan",
  pending: "Kutilmoqda",
};

/**
 * Birlik turiga qarab tan narxni hisoblaydi.
 * Yangi sotuvlarda item.cost_price > 0 bo'ladi (sell_unit ga mos saqlangan).
 * Eski sotuvlarda cost_price = 0 → medicine.cost_price dan fallback.
 */
function calcItemCost(item: any, med: any): number {
  if (item.cost_price > 0) {
    return item.quantity * item.cost_price;
  }
  const medCost = Number(med?.cost_price || 0);
  const unitQty = item.unit_quantity || 1;
  const sellUnit = item.sell_unit || med?.unit || "";
  const medUnit = med?.unit || "";
  if (sellUnit !== medUnit && unitQty > 1) {
    return item.quantity * (medCost / unitQty);
  }
  return item.quantity * medCost;
}

function calcSaleCost(items: any[], medicines: Map<string, any>): number {
  return items.reduce((sum, item) => sum + calcItemCost(item, medicines.get(item.medicine_id)), 0);
}

const Sales = () => {
  const [sales, setSales] = useState<any[]>([]);
  const [medicines, setMedicines] = useState<Map<string, any>>(new Map());
  const { user } = useAuth();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    const fetchData = async () => {
      try {
        const q = user?.branch_id ? "?limit=100000&branch_id=" + user.branch_id : user?.pharmacy_id ? "?limit=100000&pharmacy_id=" + user.pharmacy_id : "?limit=100000";
        const salesQ = user?.branch_id ? "?limit=5000&branch_id=" + user.branch_id : user?.pharmacy_id ? "?limit=5000&pharmacy_id=" + user.pharmacy_id : "?limit=5000";
        const [salesData, medsData] = await Promise.all([
          api.get<any[]>(`/sales${salesQ}`),
          api.get<any[]>(`/medicines${q}`),
        ]);
        setSales(salesData ?? []);
        const map = new Map<string, any>();
        const medsList = user?.pharmacy_id && !user?.branch_id ? (medsData ?? []).filter((m: any) => !m.branch_id) : (medsData ?? []);
        medsList.forEach((m: any) => map.set(m.id, m));
        setMedicines(map);
      } catch {
        // silently fail
      }
    };
    fetchData();
  }, []);

  const filtered = sales.filter(
    (s) =>
      (s.sale_number || "").toLowerCase().includes(search.toLowerCase()) ||
      (s.customer_name || "").toLowerCase().includes(search.toLowerCase()),
  );

  const totalRevenue = filtered.reduce((sum, s) => sum + Number(s.total_amount), 0);
  const totalCost    = filtered.reduce((sum, s) => sum + calcSaleCost(s.items ?? [], medicines), 0);
  const totalProfit  = totalRevenue - totalCost;

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  useEffect(() => { setPage(1); }, [search, pageSize]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const exportToExcel = () => {
    const rows: any[] = [];
    filtered.forEach((s) => {
      const items: any[] = s.items ?? [];
      const saleCost = calcSaleCost(items, medicines);
      const saleProfit = Number(s.total_amount) - saleCost;
      if (items.length === 0) {
        rows.push({
          "Sotuv raqami": s.sale_number,
          "Mijoz": s.customer_name || "Noma'lum",
          "Dori": "",
          "Miqdor": "",
          "Birlik": "",
          "Birlik narxi": "",
          "Jami (item)": "",
          "Tan narx (item)": "",
          "Umumiy summa": Number(s.total_amount),
          "Tan narx": saleCost,
          "Sof foyda": saleProfit,
          "To'lov": PAYMENT_LABEL[s.payment_method] || s.payment_method,
          "Holat": STATUS_LABEL[s.status] || s.status,
          "Sana": format(new Date(s.created_at), "dd.MM.yyyy HH:mm"),
        });
      } else {
        items.forEach((item, i) => {
          const med = medicines.get(item.medicine_id);
          const itemCost = calcItemCost(item, med);
          rows.push({
            "Sotuv raqami": i === 0 ? s.sale_number : "",
            "Mijoz": i === 0 ? (s.customer_name || "Noma'lum") : "",
            "Dori": med?.name || item.medicine_id,
            "Miqdor": item.quantity,
            "Birlik": item.sell_unit || med?.unit || "",
            "Birlik narxi": Number(item.unit_price),
            "Jami (item)": Number(item.total_price),
            "Tan narx (item)": itemCost,
            "Umumiy summa": i === 0 ? Number(s.total_amount) : "",
            "Tan narx": i === 0 ? saleCost : "",
            "Sof foyda": i === 0 ? saleProfit : "",
            "To'lov": i === 0 ? (PAYMENT_LABEL[s.payment_method] || s.payment_method) : "",
            "Holat": i === 0 ? (STATUS_LABEL[s.status] || s.status) : "",
            "Sana": i === 0 ? format(new Date(s.created_at), "dd.MM.yyyy HH:mm") : "",
          });
        });
      }
    });
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Sotuvlar");
    XLSX.writeFile(wb, `Sotuvlar_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="page-header">
          <h1 className="page-title">Sotuvlar tarixi</h1>
          <p className="page-description">Barcha sotuvlar va tranzaksiyalar</p>
        </div>
        <Button variant="outline" onClick={exportToExcel}>
          <Download className="w-4 h-4 mr-1" /> Excel
        </Button>
      </div>

      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
        <div className="relative w-full sm:max-w-sm flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Sotuv raqami yoki mijoz..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <div className="flex items-center gap-3 flex-wrap">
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
            <p className="text-xs text-muted-foreground">Daromad</p>
            <p className="text-base font-bold">{fmtMoney(totalRevenue)} so'm</p>
          </Card>
          <Card className="px-4 py-2">
            <p className="text-xs text-muted-foreground">Tan narx</p>
            <p className="text-base font-bold text-orange-500">{fmtMoney(totalCost)} so'm</p>
          </Card>
          <Card className="px-4 py-2">
            <p className="text-xs text-muted-foreground">Sof foyda</p>
            <p className={`text-base font-bold ${totalProfit >= 0 ? "text-green-600" : "text-destructive"}`}>
              {fmtMoney(totalProfit)} so'm
            </p>
          </Card>
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-8"></TableHead>
              <TableHead>Sotuv raqami</TableHead>
              <TableHead>Mijoz</TableHead>
              <TableHead>Mahsulotlar</TableHead>
              <TableHead className="text-right">Summa</TableHead>
              <TableHead className="text-right">Tan narx</TableHead>
              <TableHead className="text-right">Sof foyda</TableHead>
              <TableHead>To'lov usuli</TableHead>
              <TableHead>Holat</TableHead>
              <TableHead>Sana</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {paginated.length === 0 ? (
              <TableRow>
                <TableCell colSpan={10} className="text-center py-8 text-muted-foreground">
                  Sotuvlar topilmadi
                </TableCell>
              </TableRow>
            ) : (
              paginated.flatMap((sale) => {
                const items: any[] = sale.items ?? [];
                const isExpanded = expandedIds.has(sale.id);
                const saleCost   = calcSaleCost(items, medicines);
                const saleProfit = Number(sale.total_amount) - saleCost;

                const itemSummary = items
                  .map((item) => {
                    const med = medicines.get(item.medicine_id);
                    const unit = item.sell_unit || med?.unit || "";
                    return `${med?.name || "?"} × ${item.quantity} ${unit}`;
                  })
                  .join(", ");

                const mainRow = (
                  <TableRow
                    key={sale.id}
                    className="cursor-pointer hover:bg-muted/40"
                    onClick={() => items.length > 0 && toggleExpand(sale.id)}
                  >
                    <TableCell className="w-8 text-muted-foreground">
                      {items.length > 0 ? (
                        isExpanded
                          ? <ChevronDown className="w-4 h-4" />
                          : <ChevronRight className="w-4 h-4" />
                      ) : null}
                    </TableCell>
                    <TableCell className="font-medium">{sale.sale_number}</TableCell>
                    <TableCell>{sale.customer_name || "Noma'lum"}</TableCell>
                    <TableCell className="max-w-[200px] truncate text-sm text-muted-foreground">
                      {itemSummary || `${items.length} ta mahsulot`}
                    </TableCell>
                    <TableCell className="text-right font-semibold">
                      {fmtPrice(Number(sale.total_amount))} so'm
                    </TableCell>
                    <TableCell className="text-right text-orange-500 font-medium">
                      {fmtPrice(saleCost)} so'm
                    </TableCell>
                    <TableCell className={`text-right font-semibold ${saleProfit >= 0 ? "text-green-600" : "text-destructive"}`}>
                      {fmtPrice(saleProfit)} so'm
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary">
                        {PAYMENT_LABEL[sale.payment_method] || sale.payment_method}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant={sale.status === "completed" ? "default" : sale.status === "refunded" ? "destructive" : "secondary"}>
                        {STATUS_LABEL[sale.status] || sale.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground text-sm whitespace-nowrap">
                      {format(new Date(sale.created_at), "dd.MM.yyyy HH:mm")}
                    </TableCell>
                  </TableRow>
                );

                const expandedRow = isExpanded && items.length > 0 ? (
                  <TableRow key={`${sale.id}-items`}>
                    <TableCell colSpan={10} className="p-0 bg-muted/30">
                      <div className="px-8 py-3">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead className="text-xs h-8">Dori nomi</TableHead>
                              <TableHead className="text-xs h-8">Miqdor</TableHead>
                              <TableHead className="text-xs h-8">Birlik</TableHead>
                              <TableHead className="text-xs h-8 text-right">Birlik narxi</TableHead>
                              <TableHead className="text-xs h-8 text-right">Jami</TableHead>
                              <TableHead className="text-xs h-8 text-right">Tan narx</TableHead>
                              <TableHead className="text-xs h-8 text-right">Foyda</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {items.map((item) => {
                              const med = medicines.get(item.medicine_id);
                              const sellUnit = item.sell_unit || med?.unit || "";
                              const isOldRecord = !item.sell_unit;
                              const itemCost = calcItemCost(item, med);
                              const itemProfit = Number(item.total_price) - itemCost;
                              return (
                                <TableRow key={item.id} className="bg-transparent">
                                  <TableCell className="text-sm font-medium py-2">
                                    {med?.name || item.medicine_id}
                                    {med?.generic_name && (
                                      <span className="text-xs text-muted-foreground block">{med.generic_name}</span>
                                    )}
                                  </TableCell>
                                  <TableCell className="text-sm py-2">{item.quantity}</TableCell>
                                  <TableCell className="py-2">
                                    <Badge
                                      variant={isOldRecord ? "secondary" : "outline"}
                                      className="text-xs"
                                    >
                                      {sellUnit}
                                    </Badge>
                                  </TableCell>
                                  <TableCell className="text-sm text-right py-2">
                                    {fmtPrice(Number(item.unit_price))} so'm
                                  </TableCell>
                                  <TableCell className="text-sm text-right font-medium py-2">
                                    {fmtPrice(Number(item.total_price))} so'm
                                  </TableCell>
                                  <TableCell className="text-sm text-right text-orange-500 py-2">
                                    {fmtPrice(itemCost)} so'm
                                  </TableCell>
                                  <TableCell className={`text-sm text-right font-medium py-2 ${itemProfit >= 0 ? "text-green-600" : "text-destructive"}`}>
                                    {fmtPrice(itemProfit)} so'm
                                  </TableCell>
                                </TableRow>
                              );
                            })}
                          </TableBody>
                        </Table>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : null;

                return [mainRow, expandedRow].filter(Boolean);
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            Jami: {filtered.length} ta sotuv | Sahifa {page}/{totalPages}
          </p>
          <Pagination>
            <PaginationContent>
              <PaginationItem>
                <PaginationPrevious
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className={page <= 1 ? "pointer-events-none opacity-50" : "cursor-pointer"}
                />
              </PaginationItem>
              {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                let pageNum: number;
                if (totalPages <= 5) pageNum = i + 1;
                else if (page <= 3) pageNum = i + 1;
                else if (page >= totalPages - 2) pageNum = totalPages - 4 + i;
                else pageNum = page - 2 + i;
                return (
                  <PaginationItem key={pageNum}>
                    <PaginationLink
                      isActive={pageNum === page}
                      onClick={() => setPage(pageNum)}
                      className="cursor-pointer"
                    >
                      {pageNum}
                    </PaginationLink>
                  </PaginationItem>
                );
              })}
              <PaginationItem>
                <PaginationNext
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className={page >= totalPages ? "pointer-events-none opacity-50" : "cursor-pointer"}
                />
              </PaginationItem>
            </PaginationContent>
          </Pagination>
        </div>
      )}
    </div>
  );
};

export default Sales;

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import * as XLSX from "xlsx";
import { format, parseISO } from "date-fns";
import { fmtPrice } from "@/lib/utils";

const Branches = () => {
  const { user } = useAuth();
  const [branches, setBranches] = useState<any[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<any | null>(null);
  const [filter, setFilter] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetch = async () => {
      if (!user?.pharmacy_id) {
        setBranches([]);
        setLoading(false);
        return;
      }
      try {
        const data = await api.get<any[]>(`/branches?pharmacy_id=${user.pharmacy_id}&limit=500`);
        setBranches(data ?? []);
        if (data && data.length) setSelected(data[0].id);
      } catch {
        setBranches([]);
      } finally {
        setLoading(false);
      }
    };
    fetch();
  }, [user?.pharmacy_id]);

  useEffect(() => {
    if (!selected) { setMetrics(null); return; }
    let mounted = true;
    (async () => {
      try {
        const q = `?pharmacy_id=${user?.pharmacy_id || ""}&branch_id=${selected}`;
        const d = await api.get<any>(`/reports/dashboard/pharmacy${q}`);
        if (mounted) setMetrics(d);
      } catch {
        if (mounted) setMetrics(null);
      }
    })();
    return () => { mounted = false; };
  }, [selected, user?.pharmacy_id]);

  if (!user?.pharmacy_id) return (
    <div className="p-6">
      <h1 className="page-title">Filiallar</h1>
      <p className="page-description">Siz dorixona administratori yoki filial xodimi emassiz — filiallar faollashtirilmagan.</p>
    </div>
  );

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="page-title">Filiallar</h1>
        <p className="page-description">Filiallar ro'yxati va ularning asosiy ko'rsatkichlari</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        <div className="lg:col-span-1">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-semibold">Filiallar</CardTitle>
            </CardHeader>
            <CardContent>
                {loading ? (
                  <p className="text-sm text-muted-foreground">Yuklanmoqda...</p>
                ) : branches.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Filiallar topilmadi</p>
                ) : (
                  <div>
                    <div className="mb-3">
                      <Input placeholder="Filial nomi bo'yicha qidirish..." value={filter} onChange={(e) => setFilter(e.target.value)} />
                    </div>
                    <div className="space-y-2 max-h-[480px] overflow-y-auto">
                      {branches.filter(b => !filter || b.name.toLowerCase().includes(filter.toLowerCase())).map((b) => (
                        <button
                          key={b.id}
                          onClick={() => setSelected(b.id)}
                          className={`w-full text-left p-2 rounded-md ${selected === b.id ? 'bg-primary/10' : 'hover:bg-muted/50'}`}>
                          <div className="font-medium">{b.name}</div>
                          <div className="text-xs text-muted-foreground">{b.address || ''}</div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-3">
          {!selected ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-semibold">Ko'rsatkichlar</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">Filial tanlang.</p>
              </CardContent>
            </Card>
          ) : metrics ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-2xl border bg-card p-4">
                  <div className="text-xs font-bold text-muted-foreground">Bugungi daromad</div>
                  <div className="text-2xl font-extrabold">{fmtPrice(metrics.today_sales.amount)} so'm</div>
                  <div className="text-xs text-muted-foreground">{metrics.today_sales.count} ta sotuv</div>
                </div>

                <div className="rounded-2xl border bg-card p-4">
                  <div className="text-xs font-bold text-muted-foreground">Joriy oy</div>
                  <div className="text-2xl font-extrabold">{fmtPrice(metrics.month_sales.amount)} so'm</div>
                  <div className="text-xs text-muted-foreground">{metrics.month_sales.count} ta sotuv</div>
                </div>

                <div className="rounded-2xl border bg-card p-4">
                  <div className="text-xs font-bold text-muted-foreground">Jami dorilar</div>
                  <div className="text-2xl font-extrabold">{metrics.medicines.count.toLocaleString()}</div>
                  <div className="text-xs text-muted-foreground">Ombor: {metrics.medicines.total_stock} dona</div>
                </div>

                <div className="rounded-2xl border bg-card p-4">
                  <div className="text-xs font-bold text-muted-foreground">Kam qoldiq</div>
                  <div className="text-2xl font-extrabold">{metrics.low_stock_count}</div>
                  <div className="text-xs text-muted-foreground">Min chegaradan past</div>
                </div>
              </div>

              <Card>
                <CardHeader>
                  <CardTitle className="text-sm font-semibold">Haftalik sotuvlar</CardTitle>
                </CardHeader>
                <CardContent>
                  {metrics.weekly_sales && metrics.weekly_sales.length > 0 ? (
                    <div className="text-sm">
                      {metrics.weekly_sales.map((d: any) => (
                        <div key={d.date} className="flex items-center justify-between py-1 border-b last:border-0">
                          <div>{format(parseISO(d.date), 'dd MMM')}</div>
                          <div className="font-medium">{fmtPrice(d.total)} so'm</div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">Ma'lumot yo'q</p>
                  )}
                </CardContent>
              </Card>
              <div className="flex items-center gap-2">
                <Button onClick={() => {
                  // build excel
                  const wb = XLSX.utils.book_new();
                  const summary = [
                    ["Ko'rsatkich", "Qiymat"],
                    ["Bugungi daromad", Math.round(metrics.today_sales.amount)],
                    ["Bugungi sotuvlar soni", metrics.today_sales.count],
                    ["Joriy oy daromadi", Math.round(metrics.month_sales.amount)],
                    ["Joriy oy sotuvlar soni", metrics.month_sales.count],
                    ["Jami dorilar (soni)", metrics.medicines.count],
                    ["Ombor jami dona", metrics.medicines.total_stock],
                    ["Kam qoldiq", metrics.low_stock_count],
                    ["Qarzdorlik", metrics.total_debt ?? 0],
                    ["Kutilayotgan buyurtmalar", metrics.pending_orders ?? 0],
                  ];
                  const ws1 = XLSX.utils.aoa_to_sheet(summary);
                  XLSX.utils.book_append_sheet(wb, ws1, "Summary");

                  const weeklyRows = [["Sana", "Daromad", "Sotuvlar soni"]];
                  (metrics.weekly_sales || []).forEach((r: any) => weeklyRows.push([r.date, Math.round(r.total || 0), r.count || 0]));
                  const ws2 = XLSX.utils.aoa_to_sheet(weeklyRows);
                  XLSX.utils.book_append_sheet(wb, ws2, "Weekly Sales");

                  const name = `filial_${selected}_${(new Date()).toISOString().slice(0,10)}.xlsx`;
                  XLSX.writeFile(wb, name);
                }}>Hisobot (Excel)</Button>
              </div>

            </div>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-semibold">Ko'rsatkichlar</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">Ma'lumot yuklanmadi</p>
                <div className="mt-3">
                  <Button onClick={() => setSelected(selected)}>Yuklashni qayta urinib ko'rish</Button>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
};

export default Branches;

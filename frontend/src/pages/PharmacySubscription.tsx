import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  AlertTriangle, CreditCard, Clock, CheckCircle, XCircle,
  Users, Building2, Calendar, Zap, Package, ShoppingCart,
  BarChart3, Bell, FileText, Globe, Shield, Star
} from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAuth } from "@/hooks/useAuth";

// Map common feature string to an icon
const featureIcon = (f: string) => {
  const lower = f.toLowerCase();
  if (lower.includes("analitik") || lower.includes("hisobot") || lower.includes("statist")) return <BarChart3 className="w-4 h-4" />;
  if (lower.includes("bildirishnoma") || lower.includes("eslatma") || lower.includes("xabar")) return <Bell className="w-4 h-4" />;
  if (lower.includes("kassa") || lower.includes("sotuv") || lower.includes("pos")) return <ShoppingCart className="w-4 h-4" />;
  if (lower.includes("tender")) return <FileText className="w-4 h-4" />;
  if (lower.includes("api") || lower.includes("integratsiya")) return <Globe className="w-4 h-4" />;
  if (lower.includes("xavfsiz") || lower.includes("himoya")) return <Shield className="w-4 h-4" />;
  if (lower.includes("dori") || lower.includes("medicine")) return <Package className="w-4 h-4" />;
  return <CheckCircle className="w-4 h-4" />;
};

// Normalize features — can be list or dict
const normalizeFeatures = (features: unknown): string[] => {
  if (!features) return [];
  if (Array.isArray(features)) return features.map(String);
  if (typeof features === "object") {
    return Object.entries(features as Record<string, unknown>)
      .filter(([, v]) => Boolean(v))
      .map(([k]) => k);
  }
  return [];
};

const PharmacySubscription = () => {
  const { user } = useAuth();
  const [subscription, setSubscription] = useState<any>(null);
  const [payments, setPayments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [branch, setBranch] = useState<any>(null);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    const tasks: PromiseSettledResult<any>[] = [] as any;
    const p1 = api.get<any>("/pharmacies/my/subscription");
    const p2 = api.get<any[]>("/pharmacies/my/payments");
    const p3 = user?.branch_id ? api.get<any>("/branches/my").catch(() => null) : Promise.resolve(null as any);

    Promise.allSettled([p1, p2, p3]).then(([subRes, payRes, brRes]) => {
      if (subRes.status === "fulfilled") setSubscription(subRes.value);
      if (payRes.status === "fulfilled") setPayments(payRes.value ?? []);
      if (brRes?.status === "fulfilled") setBranch(brRes.value ?? null);
    }).finally(() => setLoading(false));
  }, [user]);

  const pharmacy = subscription?.pharmacy;
  const tariff = subscription?.tariff;
  const daysLeft: number | null = subscription?.days_left ?? null;
  const isActive: boolean = subscription?.subscription_active ?? false;
  const isExpired = daysLeft !== null && !isActive;
  const isWarning = isActive && daysLeft !== null && daysLeft <= 7;
  const features = normalizeFeatures(tariff?.features);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64 text-muted-foreground text-sm">
        Yuklanmoqda...
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="page-title">Tarif reja va to'lovlar</h1>
        <p className="page-description">Dorixonangiz obuna holati va tarif imkoniyatlari</p>
      </div>

      {/* Subscription status banner */}
      {(isExpired || isWarning) && (
        <Card className={isExpired ? "bg-destructive/10 border-destructive" : "bg-orange-50 border-orange-300 dark:bg-orange-950/20 dark:border-orange-800"}>
          <CardContent className="py-4 flex items-start gap-3">
            <AlertTriangle className={`w-5 h-5 mt-0.5 shrink-0 ${isExpired ? "text-destructive" : "text-orange-600"}`} />
            <div>
              <p className="font-semibold">
                {isExpired
                  ? "Obuna muddati tugagan! Xizmatdan foydalanishni davom ettirish uchun to'lovni amalga oshiring."
                  : `Obuna muddati tugashiga ${daysLeft} kun qoldi. To'lovni o'z vaqtida amalga oshiring.`}
              </p>
                <p className="text-sm text-muted-foreground mt-1">
                Dorixona: <strong>{pharmacy?.name}</strong>
                {branch?.name && <> | Filial: <strong>{branch.name}</strong></>}
                {pharmacy?.inn && <> | INN: <code className="font-mono">{pharmacy.inn}</code></>}
                {tariff && <> | Summa: <strong>{Number(tariff.price).toLocaleString()} so'm</strong></>}
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Tariff overview */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Plan name */}
        <Card>
          <CardContent className="pt-5 pb-5">
            <div className="flex items-start gap-3">
              <div className="rounded-lg bg-primary/10 p-2.5">
                <Star className="w-5 h-5 text-primary" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Joriy tarif</p>
                <p className="text-xl font-bold mt-0.5">{tariff?.name ?? "Belgilanmagan"}</p>
                {tariff && (
                  <p className="text-sm text-muted-foreground mt-1">
                    {Number(tariff.price).toLocaleString()} so'm / {tariff.duration_days} kun
                  </p>
                )}
                {tariff?.description && (
                  <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{tariff.description}</p>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Subscription status */}
        <Card>
          <CardContent className="pt-5 pb-5">
            <div className="flex items-start gap-3">
              <div className={`rounded-lg p-2.5 ${isActive ? "bg-green-100 dark:bg-green-900/30" : "bg-destructive/10"}`}>
                <Calendar className={`w-5 h-5 ${isActive ? "text-green-600" : "text-destructive"}`} />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Obuna holati</p>
                {daysLeft === null ? (
                  <p className="text-lg font-bold mt-0.5 text-muted-foreground">Belgilanmagan</p>
                ) : isExpired ? (
                  <p className="text-xl font-bold mt-0.5 text-destructive">Muddati tugagan</p>
                ) : (
                  <p className={`text-xl font-bold mt-0.5 ${isWarning ? "text-orange-600" : "text-green-600"}`}>
                    {daysLeft} kun qoldi
                  </p>
                )}
                <div className="text-xs text-muted-foreground mt-1 space-y-0.5">
                  {pharmacy?.subscription_start && (
                    <p>Boshlangan: {new Date(pharmacy.subscription_start).toLocaleDateString("uz-UZ")}</p>
                  )}
                  {pharmacy?.subscription_end && (
                    <p>Tugaydi: {new Date(pharmacy.subscription_end).toLocaleDateString("uz-UZ")}</p>
                  )}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Limits */}
        <Card>
          <CardContent className="pt-5 pb-5">
            <div className="flex items-start gap-3">
              <div className="rounded-lg bg-blue-100 dark:bg-blue-900/30 p-2.5">
                <Zap className="w-5 h-5 text-blue-600" />
              </div>
              <div className="flex-1">
                <p className="text-sm text-muted-foreground">Limit</p>
                <div className="mt-1.5 space-y-1.5">
                  <div className="flex items-center gap-2 text-sm">
                    <Building2 className="w-4 h-4 text-muted-foreground" />
                    <span>Max filiallar: <strong>{tariff?.max_branches ?? "—"}</strong></span>
                  </div>
                  <div className="flex items-center gap-2 text-sm">
                    <Users className="w-4 h-4 text-muted-foreground" />
                    <span>Max foydalanuvchilar: <strong>{tariff?.max_users ?? "—"}</strong></span>
                  </div>
                  {pharmacy?.inn && (
                    <div className="pt-1 border-t">
                      <p className="text-[11px] text-muted-foreground">INN</p>
                      <code className="text-sm font-mono font-semibold">{pharmacy.inn}</code>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Features */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <CheckCircle className="w-4 h-4 text-primary" /> Tarif imkoniyatlari
          </CardTitle>
        </CardHeader>
        <CardContent>
          {!tariff ? (
            <p className="text-sm text-muted-foreground">Tarif reja belgilanmagan. Iltimos, administrator bilan bog'laning.</p>
          ) : features.length === 0 ? (
            <p className="text-sm text-muted-foreground">Ushbu tarif uchun imkoniyatlar ro'yxati mavjud emas.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {features.map((f, i) => (
                <div
                  key={i}
                  className="flex items-center gap-2.5 rounded-lg border bg-muted/30 px-3 py-2.5 text-sm"
                >
                  <span className="text-primary shrink-0">{featureIcon(f)}</span>
                  <span className="font-medium">{f}</span>
                </div>
              ))}
            </div>
          )}

          {/* Locked features hint */}
          {tariff && (
            <div className="mt-4 pt-4 border-t">
              <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                <XCircle className="w-3.5 h-3.5 text-muted-foreground" />
                Yuqori tarif rejasiga o'tish orqali qo'shimcha imkoniyatlardan foydalaning
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Payment methods */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <CreditCard className="w-4 h-4" /> To'lov usullari
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {["Click", "Payme"].map((provider) => (
              <div key={provider} className="border rounded-lg p-4 flex items-center gap-4 bg-muted/30">
                <div className="w-11 h-11 rounded-lg bg-background border flex items-center justify-center">
                  <CreditCard className="w-5 h-5 text-muted-foreground" />
                </div>
                <div>
                  <p className="font-semibold">{provider}</p>
                  {pharmacy?.inn && (
                    <p className="text-sm text-muted-foreground">
                      INN: <code className="font-mono">{pharmacy.inn}</code>
                    </p>
                  )}
                  <p className="text-xs text-muted-foreground">{provider} ilovasida "Qulay Apteka" xizmatini toping</p>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Payment history */}
      <div>
        <h2 className="text-lg font-bold mb-3 flex items-center gap-2">
          <Clock className="w-5 h-5" /> To'lovlar tarixi
        </h2>
        <div className="rounded-xl border bg-card overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Summa</TableHead>
                <TableHead>To'lov usuli</TableHead>
                <TableHead>Davr</TableHead>
                <TableHead>Holati</TableHead>
                <TableHead>Sana</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {payments.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center py-10 text-muted-foreground">
                    To'lovlar tarixi mavjud emas
                  </TableCell>
                </TableRow>
              ) : payments.map((pay) => (
                <TableRow key={pay.id}>
                  <TableCell className="font-medium">{Number(pay.amount).toLocaleString()} so'm</TableCell>
                  <TableCell className="capitalize">
                    {pay.payment_method}
                    {pay.payment_provider ? ` (${pay.payment_provider})` : ""}
                  </TableCell>
                  <TableCell className="text-sm">
                    {pay.period_start && pay.period_end
                      ? `${new Date(pay.period_start).toLocaleDateString("uz-UZ")} — ${new Date(pay.period_end).toLocaleDateString("uz-UZ")}`
                      : "—"}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        pay.status === "completed" ? "default"
                        : pay.status === "pending" ? "secondary"
                        : "destructive"
                      }
                    >
                      {pay.status === "completed" ? "To'langan"
                        : pay.status === "pending" ? "Kutilmoqda"
                        : "Bekor"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {new Date(pay.created_at).toLocaleDateString("uz-UZ")}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  );
};

export default PharmacySubscription;

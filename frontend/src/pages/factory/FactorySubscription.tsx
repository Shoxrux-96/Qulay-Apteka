import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  AlertTriangle, CreditCard, Clock, CheckCircle, XCircle,
  Users, Building2, Calendar, Zap, Package,
  BarChart3, Bell, Globe, Shield, Star, Store,
} from "lucide-react";

const featureIcon = (f: string) => {
  const lower = f.toLowerCase();
  if (lower.includes("analitik") || lower.includes("hisobot") || lower.includes("statist")) return <BarChart3 className="w-4 h-4" />;
  if (lower.includes("bildirishnoma") || lower.includes("eslatma")) return <Bell className="w-4 h-4" />;
  if (lower.includes("marketplace") || lower.includes("bozor")) return <Store className="w-4 h-4" />;
  if (lower.includes("api") || lower.includes("integratsiya")) return <Globe className="w-4 h-4" />;
  if (lower.includes("xavfsiz") || lower.includes("himoya")) return <Shield className="w-4 h-4" />;
  if (lower.includes("dori") || lower.includes("mahsulot")) return <Package className="w-4 h-4" />;
  return <CheckCircle className="w-4 h-4" />;
};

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

const FactorySubscription = () => {
  const { user } = useAuth();

  const { data: subscription, isLoading: subLoading } = useQuery({
    queryKey: ["factory-subscription", user?.factory_id],
    queryFn: () => api.get<any>("/factories/my/subscription"),
    enabled: !!user,
  });

  const { data: payments = [], isLoading: payLoading } = useQuery({
    queryKey: ["factory-payments", user?.factory_id],
    queryFn: () => api.get<any[]>("/factories/my/payments"),
    enabled: !!user,
  });

  const factory = subscription?.factory;
  const tariff = subscription?.tariff;
  const daysLeft: number | null = subscription?.days_left ?? null;
  const isActive: boolean = subscription?.subscription_active ?? false;
  const isExpired = daysLeft !== null && !isActive;
  const isWarning = isActive && daysLeft !== null && daysLeft <= 7;
  const features = normalizeFeatures(tariff?.features);

  if (subLoading) {
    return (
      <div className="flex items-center justify-center h-64 text-muted-foreground text-sm">
        Yuklanmoqda...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl md:text-2xl font-bold">Tarif reja va to'lovlar</h1>
        <p className="text-sm text-muted-foreground">Zavodingiz obuna holati va tarif imkoniyatlari</p>
      </div>

      {/* Status banner */}
      {(isExpired || isWarning) && (
        <Card className={isExpired ? "bg-destructive/10 border-destructive" : "bg-orange-50 border-orange-300 dark:bg-orange-950/20 dark:border-orange-800"}>
          <CardContent className="py-4 flex items-start gap-3">
            <AlertTriangle className={`w-5 h-5 mt-0.5 shrink-0 ${isExpired ? "text-destructive" : "text-orange-600"}`} />
            <div>
              <p className="font-semibold">
                {isExpired
                  ? "Obuna muddati tugagan! Xizmatdan foydalanishni davom ettirish uchun administrator bilan bog'laning."
                  : `Obuna muddati tugashiga ${daysLeft} kun qoldi. Administrator bilan bog'laning.`}
              </p>
              {factory && (
                <p className="text-sm text-muted-foreground mt-1">
                  Zavod: <strong>{factory.name}</strong>
                  {factory.inn && <> | INN: <code className="font-mono">{factory.inn}</code></>}
                  {tariff && <> | Tarif: <strong>{tariff.name}</strong></>}
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* No subscription yet */}
      {!subLoading && !tariff && (
        <Card className="border-dashed">
          <CardContent className="py-8 text-center text-muted-foreground">
            <CreditCard className="w-10 h-10 mx-auto mb-3 opacity-30" />
            <p className="font-medium">Tarif reja belgilanmagan</p>
            <p className="text-sm mt-1">Iltimos, administrator bilan bog'laning</p>
          </CardContent>
        </Card>
      )}

      {/* Overview cards */}
      {tariff && (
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
                  <p className="text-xl font-bold mt-0.5">{tariff.name}</p>
                  <p className="text-sm text-muted-foreground mt-1">
                    {Number(tariff.price).toLocaleString()} so'm / {tariff.duration_days} kun
                  </p>
                  {tariff.description && (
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
                <div className={`rounded-lg p-2.5 ${
                  isActive ? "bg-green-100 dark:bg-green-900/30"
                  : daysLeft === null ? "bg-muted"
                  : "bg-destructive/10"
                }`}>
                  <Calendar className={`w-5 h-5 ${
                    isActive ? "text-green-600"
                    : daysLeft === null ? "text-muted-foreground"
                    : "text-destructive"
                  }`} />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Obuna holati</p>
                  {daysLeft === null ? (
                    <p className="text-lg font-bold mt-0.5 text-muted-foreground">To'lov yo'q</p>
                  ) : isExpired ? (
                    <p className="text-xl font-bold mt-0.5 text-destructive">Muddati tugagan</p>
                  ) : (
                    <p className={`text-xl font-bold mt-0.5 ${isWarning ? "text-orange-600" : "text-green-600"}`}>
                      {daysLeft} kun qoldi
                    </p>
                  )}
                  <div className="text-xs text-muted-foreground mt-1 space-y-0.5">
                    {factory?.subscription_start && (
                      <p>Boshlangan: {new Date(factory.subscription_start).toLocaleDateString("uz-UZ")}</p>
                    )}
                    {factory?.subscription_end && (
                      <p>Tugaydi: {new Date(factory.subscription_end).toLocaleDateString("uz-UZ")}</p>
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
                  <p className="text-sm text-muted-foreground">Limit va ma'lumotlar</p>
                  <div className="mt-1.5 space-y-1.5">
                    <div className="flex items-center gap-2 text-sm">
                      <Building2 className="w-4 h-4 text-muted-foreground" />
                      <span>Max filiallar: <strong>{tariff.max_branches ?? "—"}</strong></span>
                    </div>
                    <div className="flex items-center gap-2 text-sm">
                      <Users className="w-4 h-4 text-muted-foreground" />
                      <span>Max foydalanuvchilar: <strong>{tariff.max_users ?? "—"}</strong></span>
                    </div>
                    {factory?.inn && (
                      <div className="pt-1 border-t">
                        <p className="text-[11px] text-muted-foreground">INN</p>
                        <code className="text-sm font-mono font-semibold">{factory.inn}</code>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Features */}
      {tariff && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-primary" /> Tarif imkoniyatlari
            </CardTitle>
          </CardHeader>
          <CardContent>
            {features.length === 0 ? (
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
            <div className="mt-4 pt-4 border-t">
              <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                <XCircle className="w-3.5 h-3.5 text-muted-foreground" />
                Yuqori tarif rejasiga o'tish uchun administrator bilan bog'laning
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Payment info */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <CreditCard className="w-4 h-4" /> To'lov ma'lumotlari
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
                  {factory?.inn && (
                    <p className="text-sm text-muted-foreground">
                      INN: <code className="font-mono">{factory.inn}</code>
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
              {payLoading ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center py-8">
                    <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto" />
                  </TableCell>
                </TableRow>
              ) : payments.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center py-10 text-muted-foreground">
                    To'lovlar tarixi mavjud emas
                  </TableCell>
                </TableRow>
              ) : payments.map((pay: any) => (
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

export default FactorySubscription;

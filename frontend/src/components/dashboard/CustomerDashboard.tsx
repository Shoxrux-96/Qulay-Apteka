import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import StatCard from "./StatCard";
import { fmtMoney } from "@/lib/utils";
import { ShoppingCart, Package, CreditCard, Clock } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useNavigate } from "react-router-dom";

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  pending: { label: "Kutilmoqda", color: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400" },
  confirmed: { label: "Tasdiqlangan", color: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400" },
  delivered: { label: "Yetkazildi", color: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400" },
  cancelled: { label: "Bekor qilindi", color: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400" },
};

const CustomerDashboard = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [orders, setOrders] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [stats, setStats] = useState({ totalOrders: 0, totalSpent: 0, pendingOrders: 0 });

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [ordersData, productsData] = await Promise.all([
          api.get<any[]>("/orders?limit=500").catch(() => []),
          api.get<any[]>("/marketplace/products?limit=6").catch(() => []),
        ]);

        const myOrders = (ordersData ?? []);
        const totalSpent = myOrders.reduce((sum: number, o: any) => sum + Number(o.total_amount || 0), 0);
        const pendingOrders = myOrders.filter((o: any) => o.status === "pending").length;

        setOrders(myOrders.slice(0, 5));
        setStats({ totalOrders: myOrders.length, totalSpent, pendingOrders });
        setProducts((productsData ?? []).slice(0, 4));
      } catch {
        // silently fail
      }
    };

    fetchData();
  }, [user?.id]);

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="page-header">
        <h1 className="page-title">Xush kelibsiz, {user?.full_name?.split(" ")[0]}!</h1>
        <p className="page-description">Buyurtmalaringiz va xaridlaringiz ko'rinishi</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard title="Jami buyurtmalar" value={stats.totalOrders} icon={ShoppingCart} variant="primary" />
        <StatCard
          title="Jami xarajat"
          value={`${fmtMoney(stats.totalSpent)} so'm`}
          icon={CreditCard}
        />
        <StatCard
          title="Kutilayotgan"
          value={stats.pendingOrders}
          icon={Clock}
          variant={stats.pendingOrders > 0 ? "warning" : "default"}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="font-display text-base">So'nggi buyurtmalar</CardTitle>
            <Button variant="ghost" size="sm" onClick={() => navigate("/orders")}>
              Barchasi
            </Button>
          </CardHeader>
          <CardContent>
            {orders.length === 0 ? (
              <div className="text-center py-8 space-y-3">
                <ShoppingCart className="w-10 h-10 mx-auto text-muted-foreground opacity-40" />
                <p className="text-sm text-muted-foreground">Hali buyurtmalar yo'q</p>
                <Button size="sm" onClick={() => navigate("/marketplace")}>
                  Marketplace
                </Button>
              </div>
            ) : (
              <div className="space-y-3">
                {orders.map((order) => {
                  const status = STATUS_LABELS[order.status] ?? { label: order.status, color: "bg-accent text-accent-foreground" };
                  return (
                    <div
                      key={order.id}
                      className="flex justify-between items-center py-2 border-b border-border last:border-0"
                    >
                      <div>
                        <p className="text-sm font-medium">{order.order_number ?? `#${order.id?.slice(0, 8)}`}</p>
                        <p className="text-xs text-muted-foreground">
                          {new Date(order.created_at).toLocaleDateString("uz-UZ")}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${status.color}`}>
                          {status.label}
                        </span>
                        <p className="text-sm font-semibold">
                          {Number(order.total_amount || 0).toLocaleString()} so'm
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="font-display text-base">Marketplace mahsulotlari</CardTitle>
            <Button variant="ghost" size="sm" onClick={() => navigate("/marketplace")}>
              Ko'rish
            </Button>
          </CardHeader>
          <CardContent>
            {products.length === 0 ? (
              <div className="text-center py-8 space-y-3">
                <Package className="w-10 h-10 mx-auto text-muted-foreground opacity-40" />
                <p className="text-sm text-muted-foreground">Mahsulotlar yo'q</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {products.map((product) => (
                  <div
                    key={product.id}
                    className="p-3 rounded-lg border border-border hover:border-primary/50 cursor-pointer transition-colors"
                    onClick={() => navigate("/marketplace")}
                  >
                    <p className="text-sm font-medium truncate">{product.name}</p>
                    <p className="text-xs text-muted-foreground mt-0.5 truncate">{product.factory_name ?? "Zavod"}</p>
                    <p className="text-sm font-semibold text-primary mt-1">
                      {Number(product.price || 0).toLocaleString()} so'm
                    </p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default CustomerDashboard;

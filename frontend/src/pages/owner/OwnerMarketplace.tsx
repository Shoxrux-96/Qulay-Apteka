import { useEffect, useMemo, useState } from "react";
import { fmtPrice } from "@/lib/utils";
import { api } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Search, ShoppingCart, Package, Minus, Plus, X, SlidersHorizontal, Tag } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { differenceInDays, parseISO } from "date-fns";

const SEARCH_FIELDS = [
  { value: "all", label: "Barchasi bo'yicha" },
  { value: "name", label: "Nomi" },
  { value: "generic_name", label: "Generik nomi" },
  { value: "inn", label: "INN" },
  { value: "manufacturer", label: "Ishlab chiqaruvchi" },
  { value: "factory_name", label: "Zavod nomi" },
];

const OwnerMarketplace = () => {
  const [products, setProducts] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [searchField, setSearchField] = useState("all");
  const [category, setCategory] = useState("__all__");
  const [onlyInStock, setOnlyInStock] = useState(false);
  const [onlyDiscount, setOnlyDiscount] = useState(false);
  const [orderMap, setOrderMap] = useState<Record<string, number>>({});
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    (async () => {
      try {
        const data = await api.get<any[]>("/marketplace/products?limit=100000");
        setProducts(data ?? []);
      } catch {
        // silently fail
      }
    })();
  }, []);

  // Dynamic categories from data
  const categories = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => { if (p.category) set.add(p.category); });
    return Array.from(set).sort();
  }, [products]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      // Search filter
      if (q) {
        const fields: Record<string, string> = {
          name: (p.name || "").toLowerCase(),
          generic_name: (p.generic_name || "").toLowerCase(),
          inn: (p.inn || "").toLowerCase(),
          manufacturer: (p.manufacturer || "").toLowerCase(),
          factory_name: (p.factory_name || "").toLowerCase(),
        };
        if (searchField === "all") {
          const hit = Object.values(fields).some((v) => v.includes(q));
          if (!hit) return false;
        } else {
          if (!(fields[searchField] || "").includes(q)) return false;
        }
      }
      // Category filter
      if (category !== "__all__" && p.category !== category) return false;
      // Stock filter
      if (onlyInStock && !(p.stock_available > 0)) return false;
      // Discount filter
      if (onlyDiscount && !(Number(p.discount_percent) > 0)) return false;
      return true;
    });
  }, [products, search, searchField, category, onlyInStock, onlyDiscount]);

  const getDiscountedPrice = (price: number, discount: number) =>
    discount > 0 ? price * (1 - discount / 100) : price;

  const getExpiryBadge = (expireDate: string | null) => {
    if (!expireDate) return null;
    const days = differenceInDays(parseISO(expireDate), new Date());
    if (days <= 30) return { label: `${days} kun`, variant: "destructive" as const };
    if (days <= 90) return { label: `${days} kun`, variant: "secondary" as const };
    return null;
  };

  const setQty = (id: string, qty: number) =>
    setOrderMap((prev) => ({ ...prev, [id]: qty }));

  const clearOrder = (id: string) =>
    setOrderMap((prev) => { const n = { ...prev }; delete n[id]; return n; });

  const handleOrder = async (product: any) => {
    const qty = orderMap[product.id];
    if (!qty || qty < 1) return;
    setLoadingId(product.id);
    try {
      const unitPrice = getDiscountedPrice(Number(product.price), Number(product.discount_percent || 0));
      await api.post("/orders", {
        items: [{ product_id: product.id, quantity: qty, unit_price: unitPrice }],
      });
      toast({ title: "Buyurtma yaratildi!", description: `${product.name} — ${qty} ${product.unit}` });
      clearOrder(product.id);
    } catch (e: any) {
      toast({ title: "Xatolik", description: e.message, variant: "destructive" });
    } finally {
      setLoadingId(null);
    }
  };

  const hasActiveFilters = category !== "__all__" || onlyInStock || onlyDiscount;

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Marketplace</h1>
          <p className="page-description">Zavodlardan dori va mahsulotlar buyurtma bering</p>
        </div>
        <Badge variant="secondary" className="text-sm px-3 py-1">
          <ShoppingCart className="w-4 h-4 mr-1.5 inline" />
          {filtered.length} ta mahsulot
        </Badge>
      </div>

      {/* Search + field selector */}
      <div className="flex flex-col sm:flex-row gap-2">
        <Select value={searchField} onValueChange={setSearchField}>
          <SelectTrigger className="w-52 shrink-0">
            <Search className="w-4 h-4 mr-2 text-muted-foreground" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {SEARCH_FIELDS.map((f) => (
              <SelectItem key={f.value} value={f.value}>{f.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder={
              searchField === "all"
                ? "Nomi, INN, generik nomi, ishlab chiqaruvchi..."
                : `${SEARCH_FIELDS.find((f) => f.value === searchField)?.label} bo'yicha qidirish...`
            }
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search && (
            <button
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              onClick={() => setSearch("")}
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Filter bar */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1.5 text-sm text-muted-foreground mr-1">
          <SlidersHorizontal className="w-4 h-4" />
          <span>Filtr:</span>
        </div>

        {/* Category chips */}
        <button
          onClick={() => setCategory("__all__")}
          className={`px-3 py-1 rounded-full text-sm border transition-colors ${
            category === "__all__"
              ? "bg-primary text-primary-foreground border-primary"
              : "border-border hover:border-primary/50"
          }`}
        >
          Hammasi
        </button>
        {categories.map((cat) => (
          <button
            key={cat}
            onClick={() => setCategory(cat === category ? "__all__" : cat)}
            className={`px-3 py-1 rounded-full text-sm border transition-colors flex items-center gap-1.5 ${
              category === cat
                ? "bg-primary text-primary-foreground border-primary"
                : "border-border hover:border-primary/50"
            }`}
          >
            <Tag className="w-3 h-3" />
            {cat}
          </button>
        ))}

        {/* Toggle filters */}
        <div className="flex items-center gap-2 ml-auto">
          <button
            onClick={() => setOnlyInStock((v) => !v)}
            className={`px-3 py-1 rounded-full text-sm border transition-colors ${
              onlyInStock
                ? "bg-green-600 text-white border-green-600"
                : "border-border hover:border-green-500/50"
            }`}
          >
            Zaxirada bor
          </button>
          <button
            onClick={() => setOnlyDiscount((v) => !v)}
            className={`px-3 py-1 rounded-full text-sm border transition-colors ${
              onlyDiscount
                ? "bg-destructive text-destructive-foreground border-destructive"
                : "border-border hover:border-destructive/50"
            }`}
          >
            Chegirmali
          </button>
          {(hasActiveFilters || search) && (
            <button
              onClick={() => { setCategory("__all__"); setOnlyInStock(false); setOnlyDiscount(false); setSearch(""); }}
              className="px-3 py-1 rounded-full text-sm border border-border text-muted-foreground hover:text-foreground flex items-center gap-1"
            >
              <X className="w-3 h-3" /> Tozalash
            </button>
          )}
        </div>
      </div>

      {/* Cards grid */}
      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-muted-foreground gap-3">
          <Package className="w-12 h-12 opacity-30" />
          <p>Mahsulotlar topilmadi</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.map((p) => {
            const price = Number(p.price);
            const discount = Number(p.discount_percent || 0);
            const discountedPrice = getDiscountedPrice(price, discount);
            const expiryBadge = getExpiryBadge(p.expire_date);
            const qty = orderMap[p.id];
            const isOrdering = qty !== undefined;

            return (
              <div
                key={p.id}
                className="rounded-xl border border-border bg-card flex flex-col overflow-hidden hover:shadow-md transition-shadow"
              >
                {/* Image */}
                <div className="h-40 bg-muted flex items-center justify-center relative overflow-hidden">
                  {p.image_url ? (
                    <img src={p.image_url} alt={p.name} className="w-full h-full object-cover" />
                  ) : (
                    <Package className="w-14 h-14 text-muted-foreground/30" />
                  )}
                  {discount > 0 && (
                    <span className="absolute top-2 right-2 bg-destructive text-destructive-foreground text-xs font-bold px-2 py-0.5 rounded-full">
                      -{discount}%
                    </span>
                  )}
                  {expiryBadge && (
                    <span className="absolute top-2 left-2">
                      <Badge variant={expiryBadge.variant} className="text-xs">{expiryBadge.label}</Badge>
                    </span>
                  )}
                </div>

                {/* Content */}
                <div className="flex flex-col flex-1 p-4 gap-2">
                  <div>
                    <p className="font-semibold text-sm leading-snug line-clamp-2">{p.name}</p>
                    {p.generic_name && (
                      <p className="text-xs text-muted-foreground mt-0.5">{p.generic_name}</p>
                    )}
                    {p.inn && (
                      <p className="text-xs text-muted-foreground/70">INN: {p.inn}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    {p.category && (
                      <Badge variant="outline" className="text-xs">{p.category}</Badge>
                    )}
                    {p.factory_name && p.factory_name !== "—" && (
                      <span className="text-xs text-muted-foreground truncate">{p.factory_name}</span>
                    )}
                  </div>

                  {p.description && (
                    <p className="text-xs text-muted-foreground line-clamp-2">{p.description}</p>
                  )}

                  {/* Price */}
                  <div className="mt-auto pt-2">
                    {discount > 0 ? (
                      <div className="flex items-baseline gap-2">
                        <span className="text-base font-bold text-primary">
                          {fmtPrice(discountedPrice)} so'm
                        </span>
                        <span className="text-xs text-muted-foreground line-through">
                          {fmtPrice(price)} so'm
                        </span>
                      </div>
                    ) : (
                      <span className="text-base font-bold">{fmtPrice(price)} so'm</span>
                    )}
                    <div className="flex items-center gap-2 mt-1">
                      <span className={`text-xs ${p.stock_available > 0 ? "text-green-600" : "text-destructive"}`}>
                        Zaxira: {p.stock_available ?? 0} {p.unit}
                      </span>
                      {p.min_order_quantity > 1 && (
                        <span className="text-xs text-muted-foreground">· Min: {p.min_order_quantity}</span>
                      )}
                    </div>
                  </div>

                  {/* Order controls */}
                  <div className="pt-2">
                    {!isOrdering ? (
                      <Button
                        size="sm"
                        className="w-full"
                        disabled={!p.stock_available}
                        onClick={() => setQty(p.id, p.min_order_quantity || 1)}
                      >
                        <ShoppingCart className="w-4 h-4 mr-1.5" />
                        {p.stock_available ? "Buyurtma berish" : "Mavjud emas"}
                      </Button>
                    ) : (
                      <div className="space-y-2">
                        <div className="flex items-center gap-2">
                          <Button
                            size="icon"
                            variant="outline"
                            className="h-8 w-8 shrink-0"
                            onClick={() => {
                              const min = p.min_order_quantity || 1;
                              const next = qty - 1;
                              if (next < min) clearOrder(p.id);
                              else setQty(p.id, next);
                            }}
                          >
                            <Minus className="w-3 h-3" />
                          </Button>
                          <Input
                            type="number"
                            className="h-8 text-center px-1"
                            min={p.min_order_quantity || 1}
                            max={p.stock_available}
                            value={qty}
                            onChange={(e) => {
                              const v = parseInt(e.target.value);
                              if (!isNaN(v) && v > 0) setQty(p.id, v);
                            }}
                          />
                          <Button
                            size="icon"
                            variant="outline"
                            className="h-8 w-8 shrink-0"
                            onClick={() => setQty(p.id, qty + 1)}
                          >
                            <Plus className="w-3 h-3" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 shrink-0"
                            onClick={() => clearOrder(p.id)}
                          >
                            <X className="w-3 h-3" />
                          </Button>
                        </div>
                        <Button
                          size="sm"
                          className="w-full"
                          disabled={loadingId === p.id}
                          onClick={() => handleOrder(p)}
                        >
                          {loadingId === p.id ? "Yuborilmoqda..." : "Tasdiqlash"}
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default OwnerMarketplace;

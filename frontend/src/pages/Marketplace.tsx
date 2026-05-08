import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Search, Package, Store, Factory, Globe, Hash,
  Thermometer, Calendar, Layers, Phone, MapPin,
  ShoppingBag, Minus, Plus, X, AlertCircle,
} from "lucide-react";

interface Product {
  id: string;
  name: string;
  generic_name?: string;
  inn?: string;
  category?: string;
  manufacturer?: string;
  manufacturer_country?: string;
  description?: string;
  unit: string;
  price: number;
  discount_percent: number;
  min_order_quantity: number;
  stock_available: number;
  batch_number?: string;
  expire_date?: string;
  storage_temperature?: string;
  image_url?: string;
  factory_id?: string;
  factory_name: string;
  factory_phone?: string;
  factory_region?: string;
  factory_country?: string;
  is_published: boolean;
}

const CATEGORY_LABELS: Record<string, string> = {
  tabletka: "Tabletka",
  sirop: "Sirop",
  ukol: "Ukol",
  osma_ukol: "Osma ukol",
  maz: "Maz",
  kukun: "Kukun",
  kapsul: "Kapsul",
  boshqa: "Boshqa",
};

interface MarketplaceProps {
  embedded?: boolean; // Dashboard ichida ko'rsatilganda true
}

const Marketplace = ({ embedded = false }: MarketplaceProps) => {
  useAuth(); // auth guard uchun (token tekshirish)
  const { toast } = useToast();
  const qc = useQueryClient();

  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState("all");
  const [countryFilter, setCountryFilter] = useState("all");
  const [regionFilter, setRegionFilter] = useState("all");

  // Order dialog state
  const [orderTarget, setOrderTarget] = useState<Product | null>(null);
  const [qty, setQty] = useState(1);
  const [notes, setNotes] = useState("");

  const { data: allProducts = [], isLoading } = useQuery({
    queryKey: ["marketplace-products-public"],
    queryFn: () => api.get<Product[]>("/marketplace/products?limit=10000&published_only=true"),
  });

  // Extract unique filter values
  const categories = useMemo(
    () => [...new Set(allProducts.map((p) => p.category).filter(Boolean))] as string[],
    [allProducts]
  );
  const countries = useMemo(
    () => [...new Set(allProducts.map((p) => p.manufacturer_country).filter(Boolean))].sort() as string[],
    [allProducts]
  );
  const regions = useMemo(
    () => [...new Set(allProducts.map((p) => p.factory_region).filter(Boolean))].sort() as string[],
    [allProducts]
  );

  const products = useMemo(() => {
    return allProducts.filter((p) => {
      const q = search.toLowerCase();
      const matchSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.generic_name || "").toLowerCase().includes(q) ||
        (p.inn || "").toLowerCase().includes(q) ||
        (p.manufacturer || "").toLowerCase().includes(q) ||
        p.factory_name.toLowerCase().includes(q);
      const matchCat = catFilter === "all" || p.category === catFilter;
      const matchCountry = countryFilter === "all" || p.manufacturer_country === countryFilter;
      const matchRegion = regionFilter === "all" || p.factory_region === regionFilter;
      return matchSearch && matchCat && matchCountry && matchRegion;
    });
  }, [allProducts, search, catFilter, countryFilter, regionFilter]);

  const placeOrder = useMutation({
    mutationFn: async () => {
      if (!orderTarget) return;
      return api.post("/orders", {
        notes: notes || null,
        items: [
          {
            product_id: orderTarget.id,
            quantity: qty,
            unit_price: orderTarget.price,
            total_price: orderTarget.price * qty,
          },
        ],
      });
    },
    onSuccess: (data: any) => {
      toast({
        title: "Buyurtma yuborildi!",
        description: `Buyurtma №${data?.order_number} muvaffaqiyatli yaratildi`,
      });
      setOrderTarget(null);
      setQty(1);
      setNotes("");
      qc.invalidateQueries({ queryKey: ["marketplace-products-public"] });
    },
    onError: (e: any) =>
      toast({ title: "Xatolik", description: e.message, variant: "destructive" }),
  });

  const openOrder = (p: Product) => {
    setOrderTarget(p);
    setQty(p.min_order_quantity || 1);
    setNotes("");
  };

  const effectivePrice = (p: Product) =>
    p.discount_percent > 0
      ? p.price * (1 - p.discount_percent / 100)
      : p.price;

  const resetFilters = () => {
    setSearch("");
    setCatFilter("all");
    setCountryFilter("all");
    setRegionFilter("all");
  };

  const hasFilters =
    search || catFilter !== "all" || countryFilter !== "all" || regionFilter !== "all";

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Header — embedded modeda yashiriladi */}
      {!embedded && (
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <h1 className="page-title flex items-center gap-2">
              <Store className="w-6 h-6 text-primary" /> Marketplace
            </h1>
            <p className="page-description">
              Zavodlardan to'g'ridan-to'g'ri dori va mahsulotlar buyurtma qiling
            </p>
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Package className="w-4 h-4" />
            <span>{products.length} ta mahsulot</span>
          </div>
        </div>
      )}

      {/* Search + Filters */}
      <div className="flex flex-col gap-3">
        <div className="relative max-w-lg">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Nomi, INN, generik nom, ishlab chiqaruvchi, zavod..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10"
          />
        </div>
        <div className="flex flex-wrap gap-2 items-center">
          {/* Category */}
          <Select value={catFilter} onValueChange={setCatFilter}>
            <SelectTrigger className="w-[170px] h-9">
              <SelectValue placeholder="Kategoriya" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Barcha kategoriyalar</SelectItem>
              {categories.map((c) => (
                <SelectItem key={c} value={c}>{CATEGORY_LABELS[c] ?? c}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Country */}
          <Select value={countryFilter} onValueChange={setCountryFilter}>
            <SelectTrigger className="w-[160px] h-9">
              <SelectValue placeholder="Davlat" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Barcha davlatlar</SelectItem>
              {countries.map((c) => (
                <SelectItem key={c} value={c}>{c}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Region / Viloyat */}
          {regions.length > 0 && (
            <Select value={regionFilter} onValueChange={setRegionFilter}>
              <SelectTrigger className="w-[160px] h-9">
                <SelectValue placeholder="Viloyat" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Barcha viloyatlar</SelectItem>
                {regions.map((r) => (
                  <SelectItem key={r} value={r}>{r}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          {/* Reset filters */}
          {hasFilters && (
            <Button variant="ghost" size="sm" onClick={resetFilters} className="h-9 gap-1 text-muted-foreground">
              <X className="w-3.5 h-3.5" /> Tozalash
            </Button>
          )}
        </div>
      </div>

      {/* Product grid */}
      {isLoading ? (
        <div className="flex justify-center py-16">
          <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        </div>
      ) : products.length === 0 ? (
        <div className="text-center py-16 text-muted-foreground">
          <Package className="w-14 h-14 mx-auto mb-4 opacity-30" />
          <p className="font-medium">Mahsulot topilmadi</p>
          {hasFilters && (
            <Button variant="link" onClick={resetFilters} className="mt-2">
              Filtrlarni tozalash
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {products.map((p) => {
            const finalPrice = effectivePrice(p);
            const inStock = p.stock_available > 0;
            return (
              <Card
                key={p.id}
                className="flex flex-col overflow-hidden hover:shadow-lg transition-shadow duration-200"
              >
                {/* Medicine image */}
                <div className="h-36 bg-muted flex items-center justify-center overflow-hidden relative shrink-0">
                  {p.image_url ? (
                    <img src={p.image_url} alt={p.name} className="w-full h-full object-cover" />
                  ) : (
                    <Package className="w-14 h-14 text-muted-foreground/30" />
                  )}
                  {p.discount_percent > 0 && (
                    <div className="absolute top-2 right-2 bg-destructive text-destructive-foreground text-xs font-bold px-2 py-0.5 rounded-full">
                      -{p.discount_percent}%
                    </div>
                  )}
                  {!inStock && (
                    <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                      <span className="text-white text-xs font-semibold bg-black/60 px-3 py-1 rounded-full">
                        Tugagan
                      </span>
                    </div>
                  )}
                </div>

                <CardContent className="flex-1 p-4 space-y-3">
                  {/* Name */}
                  <div>
                    <h3 className="font-semibold text-sm leading-tight line-clamp-2">{p.name}</h3>
                    {p.generic_name && (
                      <p className="text-xs text-muted-foreground italic mt-0.5">{p.generic_name}</p>
                    )}
                  </div>

                  {/* Badges */}
                  <div className="flex flex-wrap gap-1">
                    {p.category && (
                      <Badge variant="secondary" className="text-[10px]">
                        {CATEGORY_LABELS[p.category] ?? p.category}
                      </Badge>
                    )}
                    <Badge variant="outline" className="text-[10px]">{p.unit}</Badge>
                  </div>

                  {/* Medicine details */}
                  <div className="space-y-1 text-xs text-muted-foreground">
                    {p.manufacturer && (
                      <div className="flex items-center gap-1.5">
                        <Factory className="w-3 h-3 shrink-0" />
                        <span className="truncate">{p.manufacturer}</span>
                      </div>
                    )}
                    {p.manufacturer_country && (
                      <div className="flex items-center gap-1.5">
                        <Globe className="w-3 h-3 shrink-0" />
                        <span>{p.manufacturer_country}</span>
                      </div>
                    )}
                    {p.inn && (
                      <div className="flex items-center gap-1.5">
                        <Hash className="w-3 h-3 shrink-0" />
                        <span className="font-mono">INN: {p.inn}</span>
                      </div>
                    )}
                    {p.batch_number && (
                      <div className="flex items-center gap-1.5">
                        <Layers className="w-3 h-3 shrink-0" />
                        <span>Partiya: {p.batch_number}</span>
                      </div>
                    )}
                    {p.expire_date && (
                      <div className="flex items-center gap-1.5">
                        <Calendar className="w-3 h-3 shrink-0" />
                        <span>Yaroqlilik: {new Date(p.expire_date).toLocaleDateString("uz-UZ")}</span>
                      </div>
                    )}
                    {p.storage_temperature && (
                      <div className="flex items-center gap-1.5">
                        <Thermometer className="w-3 h-3 shrink-0" />
                        <span>{p.storage_temperature}</span>
                      </div>
                    )}
                  </div>

                  {/* Divider */}
                  <div className="border-t border-border/50" />

                  {/* Factory info */}
                  <div className="space-y-1 text-xs">
                    <div className="flex items-center gap-1.5 font-medium text-foreground">
                      <Store className="w-3 h-3 text-primary shrink-0" />
                      <span className="truncate">{p.factory_name}</span>
                    </div>
                    {p.factory_phone && (
                      <div className="flex items-center gap-1.5 text-muted-foreground">
                        <Phone className="w-3 h-3 shrink-0" />
                        <a href={`tel:${p.factory_phone}`} className="hover:text-primary transition-colors">
                          {p.factory_phone}
                        </a>
                      </div>
                    )}
                    {p.factory_region && (
                      <div className="flex items-center gap-1.5 text-muted-foreground">
                        <MapPin className="w-3 h-3 shrink-0" />
                        <span>{p.factory_region}</span>
                      </div>
                    )}
                  </div>
                </CardContent>

                <CardFooter className="p-4 pt-0 flex flex-col gap-2">
                  {/* Price */}
                  <div className="w-full flex items-end justify-between">
                    <div>
                      <p className="text-lg font-bold text-primary leading-tight">
                        {finalPrice.toLocaleString()} so'm
                      </p>
                      {p.discount_percent > 0 && (
                        <p className="text-xs text-muted-foreground line-through">
                          {p.price.toLocaleString()} so'm
                        </p>
                      )}
                      <p className="text-xs text-muted-foreground">
                        Zaxira: {p.stock_available} {p.unit}
                        {p.min_order_quantity > 1 && ` · Min: ${p.min_order_quantity}`}
                      </p>
                    </div>
                  </div>

                  {/* Order button */}
                  <Button
                    className="w-full gap-2"
                    size="sm"
                    disabled={!inStock}
                    onClick={() => openOrder(p)}
                  >
                    <ShoppingBag className="w-4 h-4" />
                    {inStock ? "Buyurtma berish" : "Tugagan"}
                  </Button>
                </CardFooter>
              </Card>
            );
          })}
        </div>
      )}

      {/* Order dialog */}
      <Dialog open={!!orderTarget} onOpenChange={(v) => { if (!v) setOrderTarget(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShoppingBag className="w-5 h-5 text-primary" />
              Buyurtma berish
            </DialogTitle>
          </DialogHeader>

          {orderTarget && (
            <div className="space-y-4">
              {/* Product summary */}
              <div className="rounded-lg border bg-muted/30 p-3 space-y-1.5">
                <p className="font-semibold text-sm">{orderTarget.name}</p>
                {orderTarget.generic_name && (
                  <p className="text-xs text-muted-foreground italic">{orderTarget.generic_name}</p>
                )}
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Store className="w-3 h-3" />
                  <span>{orderTarget.factory_name}</span>
                  {orderTarget.factory_phone && (
                    <>
                      <span>·</span>
                      <Phone className="w-3 h-3" />
                      <a href={`tel:${orderTarget.factory_phone}`} className="hover:text-primary">
                        {orderTarget.factory_phone}
                      </a>
                    </>
                  )}
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <Badge variant="secondary" className="text-xs">
                    Zaxira: {orderTarget.stock_available} {orderTarget.unit}
                  </Badge>
                  {orderTarget.min_order_quantity > 1 && (
                    <Badge variant="outline" className="text-xs">
                      Min: {orderTarget.min_order_quantity} {orderTarget.unit}
                    </Badge>
                  )}
                </div>
              </div>

              {/* Quantity */}
              <div className="space-y-2">
                <Label>Miqdor ({orderTarget.unit})</Label>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    className="h-9 w-9 shrink-0"
                    onClick={() => setQty((q) => Math.max(orderTarget.min_order_quantity || 1, q - 1))}
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </Button>
                  <Input
                    type="number"
                    min={orderTarget.min_order_quantity || 1}
                    max={orderTarget.stock_available}
                    value={qty}
                    onChange={(e) =>
                      setQty(
                        Math.min(
                          orderTarget.stock_available,
                          Math.max(orderTarget.min_order_quantity || 1, Number(e.target.value))
                        )
                      )
                    }
                    className="text-center font-mono"
                  />
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    className="h-9 w-9 shrink-0"
                    onClick={() => setQty((q) => Math.min(orderTarget.stock_available, q + 1))}
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>

              {/* Price preview */}
              <div className="rounded-lg bg-primary/5 border border-primary/20 p-3 flex items-center justify-between">
                <span className="text-sm text-muted-foreground">
                  {effectivePrice(orderTarget).toLocaleString()} × {qty} {orderTarget.unit}
                </span>
                <span className="font-bold text-primary text-lg">
                  {(effectivePrice(orderTarget) * qty).toLocaleString()} so'm
                </span>
              </div>

              {/* Warning if qty > stock */}
              {qty > orderTarget.stock_available && (
                <div className="flex items-center gap-2 text-xs text-destructive">
                  <AlertCircle className="w-3.5 h-3.5" />
                  Mavjud zaxiradan ko'p ({orderTarget.stock_available} {orderTarget.unit})
                </div>
              )}

              {/* Notes */}
              <div className="space-y-2">
                <Label>Izoh (ixtiyoriy)</Label>
                <Textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Etkazish manzili, qo'shimcha talablar..."
                  rows={2}
                />
              </div>

              {/* Actions */}
              <div className="flex gap-2 pt-1">
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={() => setOrderTarget(null)}
                >
                  Bekor qilish
                </Button>
                <Button
                  className="flex-1 gap-2"
                  disabled={
                    placeOrder.isPending ||
                    qty < (orderTarget.min_order_quantity || 1) ||
                    qty > orderTarget.stock_available
                  }
                  onClick={() => placeOrder.mutate()}
                >
                  {placeOrder.isPending ? (
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <ShoppingBag className="w-4 h-4" />
                  )}
                  {placeOrder.isPending ? "Yuborilmoqda..." : "Buyurtma berish"}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Marketplace;

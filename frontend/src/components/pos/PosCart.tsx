import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Trash2, Plus, Minus, ShoppingCart, CreditCard, Banknote, BookOpen, MapPin } from "lucide-react";
import { fmtPrice } from "@/lib/utils";

export type PaymentMethod = "naqd" | "karta" | "qarz";

export interface CartItem {
  medicine_id: string;
  name: string;
  category: string;
  original_unit: string;       // ombordagi birlik (e.g. "pachka")
  sell_unit: string;            // sotish birligi: original_unit YOKI "dona"
  original_price: number;       // 1 original_unit narxi
  unit_quantity: number | null; // 1 original_unit = nechi dona (null yoki 1 bo'lsa sub-birlik yo'q)
  sell_price: number;           // 1 sell_unit narxi
  quantity: number;             // sell_unit da miqdor
  stock: number;                // original_unit da qolgan ombor (float)
  storage_room?: string | null;
  storage_shelf?: string | null;
  storage_row?: string | null;
  pharmacy_id?: string | null;
}

export interface DebtCustomerInfo {
  customer_name: string;
  customer_phone: string;
  due_date: string;
}

interface PosCartProps {
  cart: CartItem[];
  onUpdateQty: (id: string, delta: number) => void;
  onRemove: (id: string) => void;
  onSetQty: (id: string, qty: number) => void;
  onChangeUnit: (id: string, unit: string) => void;
  onSale: () => void;
  submitting: boolean;
  paymentMethod: PaymentMethod;
  onPaymentMethodChange: (method: PaymentMethod) => void;
  debtCustomer: DebtCustomerInfo;
  onDebtCustomerChange: (info: DebtCustomerInfo) => void;
}

/**
 * Faqat 2 holat:
 * - sell_unit === original_unit → original_price
 * - sell_unit !== original_unit (dona) → original_price / unit_quantity
 */
export function calcSellPrice(
  originalPrice: number,
  originalUnit: string,
  sellUnit: string,
  unitQuantity: number | null,
): number {
  if (sellUnit === originalUnit || !unitQuantity || unitQuantity <= 1) {
    return originalPrice;
  }
  return originalPrice / unitQuantity;
}

/** sell_unit da maksimal sotish miqdori */
export function calcMaxQty(
  stock: number,
  originalUnit: string,
  sellUnit: string,
  unitQuantity: number | null,
): number {
  if (sellUnit === originalUnit || !unitQuantity || unitQuantity <= 1) {
    return Math.floor(stock);
  }
  return Math.floor(stock * unitQuantity);
}

/** Ombor qoldig'ini ko'rsatish (original_unit da float) */
export function displayStock(
  stock: number,
  originalUnit: string,
  unitQuantity: number | null,
): string {
  if (!unitQuantity || unitQuantity <= 1) {
    return `${Math.floor(stock)} ${originalUnit}`;
  }
  const packages = Math.floor(stock);
  const pieces = Math.round((stock - packages) * unitQuantity);
  if (pieces === 0) return `${packages} ${originalUnit}`;
  return `${packages} ${originalUnit} ${pieces} dona`;
}

/** Savatch miqdori hisobga olingan qolgan ombor (original_unit da) */
export function calcRemainingStock(
  stock: number,
  sellUnit: string,
  originalUnit: string,
  quantity: number,
  unitQuantity: number | null,
): number {
  const deduction =
    sellUnit !== originalUnit && unitQuantity && unitQuantity > 1
      ? quantity / unitQuantity
      : quantity;
  return Math.max(0, stock - deduction);
}

/**
 * Faqat 2 ta variant:
 * [original_unit] — agar sub-birlik yo'q bo'lsa
 * [original_unit, "dona"] — agar unit_quantity > 1 va original "dona" bo'lmasa
 */
export function availableUnits(originalUnit: string, unitQuantity: number | null): string[] {
  if (unitQuantity && unitQuantity > 1 && originalUnit !== "dona") {
    return [originalUnit, "dona"];
  }
  return [originalUnit];
}

const PAYMENT_OPTIONS: { value: PaymentMethod; label: string; icon: React.ReactNode }[] = [
  { value: "naqd", label: "Naqd", icon: <Banknote className="w-4 h-4" /> },
  { value: "karta", label: "Karta", icon: <CreditCard className="w-4 h-4" /> },
  { value: "qarz", label: "Qarz", icon: <BookOpen className="w-4 h-4" /> },
];

const PosCart = ({
  cart, onUpdateQty, onRemove, onSetQty, onChangeUnit, onSale, submitting,
  paymentMethod, onPaymentMethodChange, debtCustomer, onDebtCustomerChange,
}: PosCartProps) => {
  const total = cart.reduce((s, c) => s + c.sell_price * c.quantity, 0);

  return (
    <Card className="flex-1 flex flex-col">
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <ShoppingCart className="w-4 h-4" /> Savatcha
          <Badge variant="secondary" className="ml-auto">{cart.length} ta dori</Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex-1 flex flex-col gap-3 overflow-hidden">
        <div className="flex-1 overflow-y-auto border rounded-lg">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-xs">Nomi</TableHead>
                <TableHead className="text-xs">Kategoriya</TableHead>
                <TableHead className="text-xs">O'lchov</TableHead>
                <TableHead className="text-xs text-right">Birlik narxi</TableHead>
                <TableHead className="text-xs text-center">Miqdor</TableHead>
                <TableHead className="text-xs text-right">Jami</TableHead>
                <TableHead className="text-xs w-10"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {cart.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8 text-muted-foreground text-sm">
                    Dori skanerlang yoki qidiring
                  </TableCell>
                </TableRow>
              ) : (
                cart.map((item) => {
                  const units = availableUnits(item.original_unit, item.unit_quantity);
                  const maxQty = calcMaxQty(item.stock, item.original_unit, item.sell_unit, item.unit_quantity);
                  const remaining = calcRemainingStock(item.stock, item.sell_unit, item.original_unit, item.quantity, item.unit_quantity);
                  const stockLabel = displayStock(remaining, item.original_unit, item.unit_quantity);

                  return (
                    <TableRow key={item.medicine_id}>
                      <TableCell className="text-sm font-medium">
                        <div>
                          <p>{item.name}</p>
                          <p className="text-xs text-muted-foreground">Qoladi: {stockLabel}</p>
                          {(item.storage_room || item.storage_shelf || item.storage_row) && (
                            <p className="text-xs text-blue-600 flex items-center gap-1 mt-0.5">
                              <MapPin className="w-3 h-3 shrink-0" />
                              {[item.storage_room, item.storage_shelf, item.storage_row].filter(Boolean).join(" · ")}
                            </p>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">{item.category || "—"}</TableCell>
                      <TableCell>
                        {units.length > 1 ? (
                          <Select value={item.sell_unit} onValueChange={(val) => onChangeUnit(item.medicine_id, val)}>
                            <SelectTrigger className="h-7 w-24 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {units.map((u) => (
                                <SelectItem key={u} value={u} className="text-xs">{u}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        ) : (
                          <span className="text-sm px-2">{item.sell_unit}</span>
                        )}
                        {item.unit_quantity && item.unit_quantity > 1 && (
                          <p className="text-xs text-muted-foreground mt-0.5 px-1">
                            1 {item.original_unit} = {item.unit_quantity} dona
                          </p>
                        )}
                      </TableCell>
                      <TableCell className="text-sm text-right">
                        <span>{fmtPrice(item.sell_price)}</span>
                        <span className="text-xs text-muted-foreground ml-0.5">so'm</span>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center justify-center gap-1">
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-6 w-6"
                            onClick={() => onUpdateQty(item.medicine_id, -1)}
                          >
                            <Minus className="w-3 h-3" />
                          </Button>
                          <Input
                            type="number"
                            value={item.quantity}
                            onChange={(e) => {
                              const val = parseInt(e.target.value) || 0;
                              if (val >= 0 && val <= maxQty) onSetQty(item.medicine_id, val);
                            }}
                            className="h-7 w-14 text-center text-sm p-0"
                            min={1}
                            max={maxQty}
                          />
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-6 w-6"
                            disabled={item.quantity >= maxQty}
                            onClick={() => onUpdateQty(item.medicine_id, 1)}
                          >
                            <Plus className="w-3 h-3" />
                          </Button>
                        </div>
                        <p className="text-center text-xs text-muted-foreground mt-0.5">
                          maks: {maxQty}
                        </p>
                      </TableCell>
                      <TableCell className="text-sm text-right font-medium">
                        {fmtPrice(item.sell_price * item.quantity)}
                      </TableCell>
                      <TableCell>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-6 w-6 text-destructive"
                          onClick={() => onRemove(item.medicine_id)}
                        >
                          <Trash2 className="w-3 h-3" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>

        {/* To'lov usuli */}
        <div className="flex gap-2">
          {PAYMENT_OPTIONS.map((opt) => (
            <Button
              key={opt.value}
              variant={paymentMethod === opt.value ? "default" : "outline"}
              size="sm"
              className="flex-1"
              onClick={() => onPaymentMethodChange(opt.value)}
            >
              {opt.icon}
              <span className="ml-1">{opt.label}</span>
            </Button>
          ))}
        </div>

        {/* Qarz ma'lumotlari */}
        {paymentMethod === "qarz" && (
          <div className="space-y-2 p-3 border rounded-lg bg-muted/50">
            <div>
              <Label className="text-xs">Mijoz ismi va familyasi *</Label>
              <Input
                value={debtCustomer.customer_name}
                onChange={(e) => onDebtCustomerChange({ ...debtCustomer, customer_name: e.target.value })}
                placeholder="Ism familya"
                className="h-8 text-sm"
              />
            </div>
            <div>
              <Label className="text-xs">Telefon raqami</Label>
              <Input
                value={debtCustomer.customer_phone}
                onChange={(e) => onDebtCustomerChange({ ...debtCustomer, customer_phone: e.target.value })}
                placeholder="+998..."
                className="h-8 text-sm"
              />
            </div>
            <div>
              <Label className="text-xs">Qarz muddati</Label>
              <Input
                type="date"
                value={debtCustomer.due_date}
                onChange={(e) => onDebtCustomerChange({ ...debtCustomer, due_date: e.target.value })}
                className="h-8 text-sm"
              />
            </div>
          </div>
        )}

        <Button
          className="w-full text-base"
          size="lg"
          disabled={
            cart.length === 0 ||
            submitting ||
            (paymentMethod === "qarz" && !debtCustomer.customer_name.trim())
          }
          onClick={onSale}
        >
          {submitting
            ? "Saqlanmoqda..."
            : `Sotuvni tasdiqlash — ${fmtPrice(total)} so'm`}
        </Button>
      </CardContent>
    </Card>
  );
};

export default PosCart;

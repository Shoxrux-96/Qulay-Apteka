import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import BarcodeScanner from "@/components/pos/BarcodeScanner";
import PosCart, {
  type CartItem, type PaymentMethod, type DebtCustomerInfo,
  calcSellPrice, calcMaxQty,
} from "@/components/pos/PosCart";
import FiscalReceiptModal, { type ReceiptData } from "@/components/pos/FiscalReceiptModal";

/* ── Main SalesPos ──────────────────────────────── */
const SalesPos = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [medicines, setMedicines] = useState<any[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("naqd");
  const [debtCustomer, setDebtCustomer] = useState<DebtCustomerInfo>({
    customer_name: "", customer_phone: "", due_date: "",
  });

  useEffect(() => { fetchMedicines(); }, []);

  const fetchMedicines = async () => {
    try {
      let q = "?limit=500";
      if (user?.branch_id) q += `&branch_id=${user.branch_id}`;
      else if (user?.pharmacy_id) q += `&pharmacy_id=${user.pharmacy_id}`;
      const data = await api.get<any[]>(`/medicines${q}`);
      const list = (data ?? []).filter((m) => m.is_active && m.stock_quantity > 0);
      const final = user?.pharmacy_id && !user?.branch_id ? list.filter((m) => !m.branch_id) : list;
      setMedicines(final);
    } catch { /* silent */ }
  };

  const addToCart = (med: any) => {
    setCart((prev) => {
      const existing = prev.find((c) => c.medicine_id === med.id);
      if (existing) {
        const maxQty = calcMaxQty(existing.stock, existing.original_unit, existing.sell_unit, existing.unit_quantity);
        if (existing.quantity >= maxQty) {
          toast({ title: "Ombor yetarli emas", variant: "destructive" });
          return prev;
        }
        return prev.map((c) =>
          c.medicine_id === med.id ? { ...c, quantity: c.quantity + 1 } : c,
        );
      }
      const originalPrice = Number(med.price);
      const unitQty = med.unit_quantity ? Number(med.unit_quantity) : null;
      return [
        ...prev,
        {
          medicine_id: med.id,
          name: med.name,
          category: med.category || "",
          original_unit: med.unit,
          sell_unit: med.unit,        // doim original birlikdan boshlanadi
          original_price: originalPrice,
          unit_quantity: unitQty,
          sell_price: originalPrice,  // doim original narxdan boshlanadi
          quantity: 1,
          stock: Number(med.stock_quantity),
          storage_room: med.storage_room || null,
          storage_shelf: med.storage_shelf || null,
          storage_row: med.storage_row || null,
          pharmacy_id: med.pharmacy_id || null,
        },
      ];
    });
  };

  const handleScan = (code: string) => {
    let med = medicines.find((m) => m.barcode && m.barcode === code);
    if (!med) med = medicines.find((m) => m.name?.toLowerCase().includes(code.toLowerCase()));
    if (!med) {
      try {
        const parsed = JSON.parse(code);
        if (parsed.barcode) med = medicines.find((m) => m.barcode === parsed.barcode);
        if (!med && parsed.name) med = medicines.find((m) => m.name?.toLowerCase().includes(parsed.name.toLowerCase()));
      } catch { /* not JSON */ }
    }
    if (!med) {
      toast({ title: "Dori topilmadi", description: `"${code}" bo'yicha dori topilmadi`, variant: "destructive" });
      return;
    }
    addToCart(med);
    toast({ title: `${med.name} savatchaga qo'shildi` });
  };

  const changeUnit = (id: string, newUnit: string) => {
    setCart((prev) =>
      prev.map((c) => {
        if (c.medicine_id !== id) return c;
        const newSellPrice = calcSellPrice(c.original_price, c.original_unit, newUnit, c.unit_quantity);
        return { ...c, sell_unit: newUnit, sell_price: newSellPrice, quantity: 1 };
      }),
    );
  };

  const updateQty = (id: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => {
          if (c.medicine_id !== id) return c;
          const maxQty = calcMaxQty(c.stock, c.original_unit, c.sell_unit, c.unit_quantity);
          const newQty = c.quantity + delta;
          if (newQty <= 0) return null;
          if (newQty > maxQty) return c;
          return { ...c, quantity: newQty };
        })
        .filter(Boolean) as CartItem[],
    );
  };

  const setQty = (id: string, qty: number) => {
    if (qty <= 0) { setCart((prev) => prev.filter((c) => c.medicine_id !== id)); return; }
    setCart((prev) => prev.map((c) => (c.medicine_id === id ? { ...c, quantity: qty } : c)));
  };

  const removeFromCart = (id: string) =>
    setCart((prev) => prev.filter((c) => c.medicine_id !== id));

  const handleSale = async () => {
    if (!cart.length || !user) return;
    if (paymentMethod === "qarz" && !debtCustomer.customer_name.trim()) {
      toast({ title: "Mijoz ismini kiriting", variant: "destructive" });
      return;
    }
    setSubmitting(true);
    const total = cart.reduce((s, c) => s + c.sell_price * c.quantity, 0);
    const customerName = paymentMethod === "qarz" ? debtCustomer.customer_name.trim() : "Noma'lum";
    const pharmacyId = user?.pharmacy_id || cart[0]?.pharmacy_id || null;

    try {
      const saleRes = await api.post<any>("/sales", {
        total_amount: total,
        customer_name: customerName,
        payment_method: paymentMethod,
        discount: 0,
        status: "completed",
        pharmacy_id: pharmacyId,
        branch_id: user?.branch_id || null,
        items: cart.map((c) => ({
          medicine_id: c.medicine_id,
          quantity: c.quantity,
          unit_price: c.sell_price,
          total_price: c.sell_price * c.quantity,
          sell_unit: c.sell_unit,
          unit_quantity: c.unit_quantity ?? undefined,
        })),
      });

      if (paymentMethod === "qarz") {
        const description = cart.map((c) => `${c.name} x${c.quantity}`).join(", ");
        await api.post("/debts", {
          customer_name: debtCustomer.customer_name.trim(),
          customer_phone: debtCustomer.customer_phone.trim() || null,
          amount: total,
          description,
          due_date: debtCustomer.due_date || null,
          branch_id: user?.branch_id || null,
          pharmacy_id: pharmacyId,
        });
      }

      // Fiskal chek ko'rsatish
      if (saleRes?.receipt_id) {
        const receiptData: ReceiptData = {
          receipt_id: saleRes.receipt_id,
          receipt_number: saleRes.receipt_number,
          sale_number: saleRes.sale_number,
          pharmacy_name: cart[0] ? (cart[0].pharmacy_id ? "" : "") : "",
          pharmacy_inn: null,
          pharmacy_address: null,
          cashier_name: user?.full_name || null,
          customer_name: customerName,
          payment_method: paymentMethod,
          total_amount: total,
          items: cart.map((c) => ({
            name: c.name,
            quantity: c.quantity,
            sell_unit: c.sell_unit,
            unit_price: c.sell_price,
            total_price: c.sell_price * c.quantity,
          })),
          created_at: new Date().toISOString(),
        };
        // Backend dan to'liq ma'lumot olish (pharmacy nomi va INN uchun)
        try {
          const full = await api.get<any>(`/receipts/${saleRes.receipt_id}`);
          receiptData.pharmacy_name = full.pharmacy_name || "";
          receiptData.pharmacy_inn = full.pharmacy_inn;
          receiptData.pharmacy_address = full.pharmacy_address;
          receiptData.created_at = full.created_at || receiptData.created_at;
          receiptData.items = full.items?.length ? full.items : receiptData.items;
        } catch { /* fallback to local data */ }
        setReceipt(receiptData);
      }

      toast({ title: "Sotuv muvaffaqiyatli amalga oshirildi!" });
      setCart([]);
      setPaymentMethod("naqd");
      setDebtCustomer({ customer_name: "", customer_phone: "", due_date: "" });
      await fetchMedicines();
    } catch (e: any) {
      toast({ title: "Xatolik", description: e.message, variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
    <FiscalReceiptModal receipt={receipt} onClose={() => setReceipt(null)} />
    <div className="flex flex-col gap-4 h-[calc(100vh-5rem)] animate-fade-in">
      <div className="shrink-0">
        <h1 className="text-xl font-display font-bold">Sotuv Kassa</h1>
        <p className="text-sm text-muted-foreground">
          Dori skanerlang yoki qidiring va savatchaga qo'shing
        </p>
      </div>

      <div className="flex-1 flex flex-col md:flex-row gap-4 min-h-0 overflow-hidden">
        <div className="w-full md:w-72 shrink-0 overflow-y-auto">
          <BarcodeScanner onScan={handleScan} />
        </div>
        <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
          <PosCart
            cart={cart}
            onUpdateQty={updateQty}
            onRemove={removeFromCart}
            onSetQty={setQty}
            onChangeUnit={changeUnit}
            onSale={handleSale}
            submitting={submitting}
            paymentMethod={paymentMethod}
            onPaymentMethodChange={setPaymentMethod}
            debtCustomer={debtCustomer}
            onDebtCustomerChange={setDebtCustomer}
          />
        </div>
      </div>
    </div>
    </>
  );
};

export default SalesPos;

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  product: any;
  onSuccess: () => void;
}

const MarketplaceProductDialog = ({ open, onOpenChange, product, onSuccess }: Props) => {
  const { toast } = useToast();
  const [form, setForm] = useState({
    name: "", generic_name: "", category: "", manufacturer: "",
    manufacturer_country: "", inn: "", batch_number: "",
    expire_date: "", storage_temperature: "", unit: "dona",
    price: "", stock_available: "", min_order_quantity: "1",
    description: "",
  });

  useEffect(() => {
    if (product) {
      setForm({
        name: product.name || "", generic_name: product.generic_name || "",
        category: product.category || "", manufacturer: product.manufacturer || "",
        manufacturer_country: product.manufacturer_country || "",
        inn: product.inn || "", batch_number: product.batch_number || "",
        expire_date: product.expire_date || "", storage_temperature: product.storage_temperature || "",
        unit: product.unit || "dona", price: String(product.price ?? ""),
        stock_available: String(product.stock_available ?? ""),
        min_order_quantity: String(product.min_order_quantity ?? "1"),
        description: product.description || "",
      });
    } else {
      setForm({
        name: "", generic_name: "", category: "", manufacturer: "",
        manufacturer_country: "", inn: "", batch_number: "",
        expire_date: "", storage_temperature: "", unit: "dona",
        price: "", stock_available: "", min_order_quantity: "1", description: "",
      });
    }
  }, [product, open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      ...form,
      price: Number(form.price) || 0,
      stock_available: Number(form.stock_available) || 0,
      min_order_quantity: Number(form.min_order_quantity) || 1,
      expire_date: form.expire_date || null,
    };
    try {
      if (product) await api.patch(`/marketplace/products/${product.id}`, payload);
      else await api.post("/marketplace/products", payload);
      toast({ title: product ? "Yangilandi" : "Qo'shildi" });
      onOpenChange(false);
      onSuccess();
    } catch (e: any) {
      toast({ title: "Xatolik", description: e.message, variant: "destructive" });
    }
  };

  const update = (key: string, value: string) => setForm((f) => ({ ...f, [key]: value }));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{product ? "Mahsulotni tahrirlash" : "Yangi mahsulot"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label>Dori nomi *</Label>
            <Input value={form.name} onChange={(e) => update("name", e.target.value)} required />
          </div>
          <div className="space-y-2">
            <Label>Generik nomi</Label>
            <Input value={form.generic_name} onChange={(e) => update("generic_name", e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Kategoriya</Label>
            <Input value={form.category} onChange={(e) => update("category", e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Zavod nomi</Label>
            <Input value={form.manufacturer} onChange={(e) => update("manufacturer", e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Ishlab chiqaruvchi davlat</Label>
            <Input value={form.manufacturer_country} onChange={(e) => update("manufacturer_country", e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>INN</Label>
            <Input value={form.inn} onChange={(e) => update("inn", e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Partiya raqami</Label>
            <Input value={form.batch_number} onChange={(e) => update("batch_number", e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Yaroqlilik muddati</Label>
            <Input type="date" value={form.expire_date} onChange={(e) => update("expire_date", e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Saqlash harorati</Label>
            <Input value={form.storage_temperature} onChange={(e) => update("storage_temperature", e.target.value)} placeholder="+2...+8°C" />
          </div>
          <div className="space-y-2">
            <Label>O'lchov birligi</Label>
            <Input value={form.unit} onChange={(e) => update("unit", e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Narxi (so'm) *</Label>
            <Input type="number" value={form.price} onChange={(e) => update("price", e.target.value)} required />
          </div>
          <div className="space-y-2">
            <Label>Zaxira miqdori</Label>
            <Input type="number" value={form.stock_available} onChange={(e) => update("stock_available", e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Min buyurtma miqdori</Label>
            <Input type="number" value={form.min_order_quantity} onChange={(e) => update("min_order_quantity", e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Tavsif</Label>
            <Input value={form.description} onChange={(e) => update("description", e.target.value)} />
          </div>
          <div className="col-span-2">
            <Button type="submit" className="w-full">{product ? "Saqlash" : "Qo'shish"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default MarketplaceProductDialog;

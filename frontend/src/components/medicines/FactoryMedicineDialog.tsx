import { useEffect, useState, useRef, useCallback } from "react";
import { Html5Qrcode } from "html5-qrcode";
import { api, apiUrl, getToken } from "@/lib/api";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import {
  ScanBarcode, Loader2, Camera, CameraOff,
  Usb, Bluetooth, ImagePlus, X,
} from "lucide-react";
import { parseBarcode, normalizeExpiry } from "@/lib/barcodeParser";

export interface FactoryMedicine {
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
  stock_available: number;
  min_order_quantity: number;
  batch_number?: string;
  expire_date?: string;
  storage_temperature?: string;
  image_url?: string;
  is_active: boolean;
  is_published: boolean;
  factory_id?: string;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  medicine: FactoryMedicine | null;
  onSuccess: () => void;
}

const CATEGORIES = [
  { value: "tabletka",  label: "Tabletka / Таблетка" },
  { value: "kapsula",   label: "Kapsula / Капсула" },
  { value: "sirop",     label: "Sirop / Сироп" },
  { value: "ukol",      label: "In'eksiya (Ukol) / Укол" },
  { value: "ampula",    label: "Ampula / Ампула" },
  { value: "shprits",   label: "Shprits / Шприц" },
  { value: "osma_ukol", label: "Osma ukol / Капельница" },
  { value: "maz",       label: "Surtma (Maz) / Мазь" },
  { value: "gel",       label: "Gel / Гель" },
  { value: "eritma",    label: "Eritma / Раствор" },
  { value: "tomchi",    label: "Tomchi / Капли" },
  { value: "kukun",     label: "Kukun / Порошок" },
  { value: "boshqa",    label: "Boshqa / Прочее" },
];

const UNITS = [
  { value: "dona",    label: "Dona / Штука" },
  { value: "ampula",  label: "Ampula / Ампула" },
  { value: "shprits", label: "Shprits / Шприц" },
  { value: "pachka",  label: "Pachka / Упаковка" },
  { value: "blok",    label: "Blok / Блок" },
  { value: "ml",      label: "Millilitr / Мл" },
  { value: "mg",      label: "Milligramm / Мг" },
  { value: "g",       label: "Gramm / Грамм" },
  { value: "kg",      label: "Kilogramm / Кг" },
  { value: "litr",    label: "Litr / Литр" },
];

const emptyForm = {
  name: "",
  generic_name: "",
  inn: "",
  category: "",
  manufacturer: "",
  manufacturer_country: "",
  description: "",
  unit: "dona",
  price: 0,
  stock_available: 0,   // faqat CREATE da ishlatiladi
  min_order_quantity: 0,
  batch_number: "",
  expire_date: "",
  storage_temperature: "",
  image_url: "",
  is_published: false,
};

const FactoryMedicineDialog = ({ open, onOpenChange, medicine, onSuccess }: Props) => {
  const [form, setForm] = useState(emptyForm);
  const [additionalQty, setAdditionalQty] = useState(0); // EDIT modeda qo'shimcha kirim
  const [loading, setLoading] = useState(false);
  const [imageUploading, setImageUploading] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [lastScanInfo, setLastScanInfo] = useState<{ type: string; raw: string } | null>(null);

  const imageInputRef = useRef<HTMLInputElement>(null);
  const barcodeInputRef = useRef<HTMLInputElement>(null);
  const scanBufferRef = useRef("");
  const scanTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const html5ScannerRef = useRef<Html5Qrcode | null>(null);
  const cameraContainerId = "factory-medicine-dialog-qr-reader";

  const { toast } = useToast();
  const { user } = useAuth();
  const isEdit = !!medicine;

  // Reset form on open/close
  useEffect(() => {
    if (medicine) {
      setForm({
        name: medicine.name,
        generic_name: medicine.generic_name ?? "",
        inn: medicine.inn ?? "",
        category: medicine.category ?? "",
        manufacturer: medicine.manufacturer ?? "",
        manufacturer_country: medicine.manufacturer_country ?? "",
        description: medicine.description ?? "",
        unit: medicine.unit,
        price: medicine.price,
        stock_available: medicine.stock_available,
        min_order_quantity: medicine.min_order_quantity,
        batch_number: medicine.batch_number ?? "",
        expire_date: medicine.expire_date ?? "",
        storage_temperature: medicine.storage_temperature ?? "",
        image_url: medicine.image_url ?? "",
        is_published: medicine.is_published,
      });
    } else {
      setForm(emptyForm);
    }
    setAdditionalQty(0);
    setLastScanInfo(null);
    setImageUploading(false);
  }, [medicine, open]);

  // Stop camera when dialog closes
  useEffect(() => {
    if (!open && cameraActive) stopCamera();
  }, [open]);

  const update = (field: string, value: any) =>
    setForm((f) => ({ ...f, [field]: value }));

  // ── Barcode parsing ──────────────────────────────────────────────────
  const applyParsedMedicine = useCallback(
    (raw: string) => {
      const result = parseBarcode(raw);

      if (result.type === "medicine") {
        const d = result.data;
        setForm((f) => ({
          ...f,
          ...(d.barcode      ? { inn: d.barcode }            : {}),
          ...(d.name         ? { name: d.name }              : {}),
          ...(d.generic_name ? { generic_name: d.generic_name } : {}),
          ...(d.manufacturer ? { manufacturer: d.manufacturer } : {}),
          ...(d.batch_number ? { batch_number: d.batch_number } : {}),
          ...(d.expire_date  ? { expire_date: normalizeExpiry(d.expire_date) } : {}),
          ...(d.storage_temperature ? { storage_temperature: d.storage_temperature } : {}),
          ...(d.price !== undefined ? { price: d.price }     : {}),
        }));
        setLastScanInfo({ type: "medicine", raw: `${d.name || ""} ${d.barcode ? "| " + d.barcode : ""}`.trim() });
        toast({ title: "Dori ma'lumotlari o'qildi", description: d.name || d.barcode || "Maydonlar to'ldirildi" });
        return;
      }

      if (result.type === "barcode") {
        setForm((f) => ({ ...f, inn: result.barcode }));
        setLastScanInfo({ type: "barcode", raw: result.barcode });
        toast({ title: "Shtrix kod o'qildi", description: `Kod: ${result.barcode}` });
        return;
      }

      setForm((f) => ({ ...f, inn: raw.slice(0, 100) }));
      setLastScanInfo({ type: "unknown", raw: raw.slice(0, 60) });
      toast({ title: "Kod o'qildi", description: raw.slice(0, 60) });
    },
    [toast]
  );

  // USB / Bluetooth hardware scanner
  useEffect(() => {
    if (!open || !scanning) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.tagName === "INPUT" && target !== barcodeInputRef.current) return;
      if (e.key === "Enter") {
        e.preventDefault();
        if (scanBufferRef.current.length > 3) applyParsedMedicine(scanBufferRef.current);
        scanBufferRef.current = "";
        return;
      }
      if (e.key.length === 1) {
        scanBufferRef.current += e.key;
        if (scanTimerRef.current) clearTimeout(scanTimerRef.current);
        scanTimerRef.current = setTimeout(() => {
          if (scanBufferRef.current.length > 3) applyParsedMedicine(scanBufferRef.current);
          scanBufferRef.current = "";
        }, 200);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      if (scanTimerRef.current) clearTimeout(scanTimerRef.current);
    };
  }, [open, scanning, applyParsedMedicine]);

  // ── Camera ───────────────────────────────────────────────────────────
  const startCamera = async () => {
    try {
      await new Promise((r) => setTimeout(r, 100));
      const scanner = new Html5Qrcode(cameraContainerId);
      html5ScannerRef.current = scanner;
      await scanner.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 220, height: 130 } },
        (decoded) => { applyParsedMedicine(decoded); },
        () => {}
      );
      setCameraActive(true);
    } catch (err) {
      toast({ title: "Kamera ochilmadi", description: String(err), variant: "destructive" });
    }
  };

  const stopCamera = async () => {
    if (html5ScannerRef.current?.isScanning) {
      await html5ScannerRef.current.stop().catch(() => {});
      html5ScannerRef.current.clear();
    }
    html5ScannerRef.current = null;
    setCameraActive(false);
  };

  // ── Image upload ─────────────────────────────────────────────────────
  const handleImageUpload = async (file: File) => {
    if (!file.type.startsWith("image/")) {
      toast({ title: "Faqat rasm fayllari", variant: "destructive" });
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast({ title: "Fayl 5 MB dan katta", variant: "destructive" });
      return;
    }
    setImageUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch(apiUrl("/upload/image"), {
        method: "POST",
        headers: { Authorization: `Bearer ${getToken() ?? ""}` },
        body: formData,
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Yuklash xatoligi");
      }
      const data = await res.json();
      update("image_url", data.url);
      toast({ title: "Rasm yuklandi" });
    } catch (e: any) {
      toast({ title: "Xatolik", description: e.message, variant: "destructive" });
    } finally {
      setImageUploading(false);
    }
  };

  // ── Submit ───────────────────────────────────────────────────────────
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    if (cameraActive) await stopCamera();

    try {
      if (isEdit) {
        // EDIT: faqat ma'lumotlarni yangilash (stock_available o'zgarmaydi)
        const editPayload = {
          name: form.name,
          generic_name: form.generic_name || null,
          inn: form.inn || null,
          category: form.category || null,
          manufacturer: form.manufacturer || null,
          manufacturer_country: form.manufacturer_country || null,
          description: form.description || null,
          unit: form.unit,
          price: Number(form.price),
          min_order_quantity: Number(form.min_order_quantity),
          batch_number: form.batch_number || null,
          expire_date: form.expire_date || null,
          storage_temperature: form.storage_temperature || null,
          image_url: form.image_url || null,
          is_published: form.is_published,
        };
        await api.patch(`/marketplace/products/${medicine.id}`, editPayload);

        // Qo'shimcha kirim bo'lsa — omborga qo'shish
        if (additionalQty > 0) {
          await api.post("/marketplace/products/adjust-stock", {
            product_id: medicine.id,
            change_type: "in",
            quantity: additionalQty,
            reason: "Qo'shimcha kirim (tahrirlash orqali)",
          });
          toast({ title: "Yangilandi", description: `+${additionalQty} ${form.unit} omborga qo'shildi` });
        } else {
          toast({ title: "Yangilandi" });
        }
      } else {
        // CREATE: boshlang'ich zaxira bilan birga saqlash
        const createPayload = {
          name: form.name,
          generic_name: form.generic_name || null,
          inn: form.inn || null,
          category: form.category || null,
          manufacturer: form.manufacturer || null,
          manufacturer_country: form.manufacturer_country || null,
          description: form.description || null,
          unit: form.unit,
          price: Number(form.price),
          stock_available: Number(form.stock_available),
          min_order_quantity: Number(form.min_order_quantity),
          batch_number: form.batch_number || null,
          expire_date: form.expire_date || null,
          storage_temperature: form.storage_temperature || null,
          image_url: form.image_url || null,
          factory_id: user?.factory_id ?? null,
          is_active: true,
          is_published: form.is_published,
        };
        await api.post("/marketplace/products", createPayload);
        toast({
          title: "Dori qo'shildi",
          description: form.stock_available > 0
            ? `${form.stock_available} ${form.unit} omborga kirim qilindi`
            : "Zaxira: 0 (omborxonadan kirim qiling)",
        });
      }
      onSuccess();
      onOpenChange(false);
    } catch (error: any) {
      toast({ title: "Xatolik", description: error.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const scanTypeColor: Record<string, string> = {
    medicine: "bg-green-100 text-green-700",
    barcode:  "bg-blue-100 text-blue-700",
    unknown:  "bg-gray-100 text-gray-600",
  };
  const scanTypeLabel: Record<string, string> = {
    medicine: "Dori ma'lumoti",
    barcode:  "Shtrix kod",
    unknown:  "Noma'lum format",
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v && cameraActive) stopCamera(); onOpenChange(v); }}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display">
            {isEdit ? "Dorini tahrirlash" : "Yangi dori qo'shish"}
          </DialogTitle>
        </DialogHeader>

        {/* ── Scanner panel ── */}
        <div className="rounded-lg border border-border bg-muted/30 space-y-3 p-3">
          <div className="flex items-center gap-3">
            <ScanBarcode className="w-5 h-5 text-primary shrink-0" />
            <div className="flex-1">
              <p className="text-sm font-medium">USB / Bluetooth skaner</p>
              <p className="text-xs text-muted-foreground">
                Dori qutisini skanerlang — maydonlar avtomatik to'ldiriladi
              </p>
            </div>
            <Switch checked={scanning} onCheckedChange={setScanning} />
          </div>

          <div className="flex items-center gap-2">
            <Badge variant={scanning ? "default" : "secondary"} className="text-[10px] gap-1">
              <Usb className="w-3 h-3" /> USB
            </Badge>
            <Badge variant={scanning ? "default" : "secondary"} className="text-[10px] gap-1">
              <Bluetooth className="w-3 h-3" /> Bluetooth
            </Badge>
            {scanning && (
              <span className="text-[11px] text-primary animate-pulse ml-1">● Skaner kutilmoqda...</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={cameraActive ? "destructive" : "outline"}
              onClick={cameraActive ? stopCamera : startCamera}
              className="gap-1"
            >
              {cameraActive
                ? <><CameraOff className="w-3.5 h-3.5" /> Kamerani o'chirish</>
                : <><Camera className="w-3.5 h-3.5" /> Kamera bilan skanerlash</>}
            </Button>
            <span className="text-[11px] text-muted-foreground">
              QR kod, shtrix kod, barcha format qo'llab-quvvatlanadi
            </span>
          </div>

          {cameraActive && (
            <div className="rounded-lg overflow-hidden bg-black aspect-video relative">
              <div id={cameraContainerId} className="w-full h-full" />
            </div>
          )}

          {lastScanInfo && (
            <div className="flex items-center gap-2 bg-background rounded px-2 py-1.5 border">
              <Badge className={`${scanTypeColor[lastScanInfo.type] ?? "bg-gray-100"} text-[10px] shrink-0`}>
                {scanTypeLabel[lastScanInfo.type] ?? lastScanInfo.type}
              </Badge>
              <span className="text-xs font-mono truncate">{lastScanInfo.raw}</span>
            </div>
          )}
        </div>

        {scanning && (
          <div className="flex items-center gap-2 p-2.5 rounded-lg border border-primary/30 bg-primary/5">
            <Loader2 className="w-4 h-4 animate-spin text-primary shrink-0" />
            <p className="text-sm text-primary">Dori qutisidagi istalgan kodni skanerlang...</p>
          </div>
        )}

        {/* ── Form ── */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">

            {/* INN / Barcode field */}
            <div className="col-span-2 space-y-2">
              <Label>INN / Shtrix kod / QR kod</Label>
              <Input
                ref={barcodeInputRef}
                value={form.inn}
                onChange={(e) => update("inn", e.target.value)}
                placeholder="Skanerlang yoki qo'lda kiriting..."
              />
            </div>

            {/* Name */}
            <div className="col-span-2 space-y-2">
              <Label>Nomi *</Label>
              <Input
                value={form.name}
                onChange={(e) => update("name", e.target.value)}
                required
                placeholder="Dori nomi"
              />
            </div>

            {/* Generic name */}
            <div className="space-y-2">
              <Label>Generik nomi</Label>
              <Input
                value={form.generic_name}
                onChange={(e) => update("generic_name", e.target.value)}
                placeholder="Xalqaro nomi"
              />
            </div>

            {/* Category */}
            <div className="space-y-2">
              <Label>Kategoriya</Label>
              <Select value={form.category} onValueChange={(v) => update("category", v)}>
                <SelectTrigger><SelectValue placeholder="Tanlang..." /></SelectTrigger>
                <SelectContent>
                  {CATEGORIES.map((c) => (
                    <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Manufacturer */}
            <div className="space-y-2">
              <Label>Ishlab chiqaruvchi</Label>
              <Input
                value={form.manufacturer}
                onChange={(e) => update("manufacturer", e.target.value)}
                placeholder="Kompaniya nomi"
              />
            </div>

            {/* Country */}
            <div className="space-y-2">
              <Label>Ishlab chiqaruvchi davlat</Label>
              <Input
                value={form.manufacturer_country}
                onChange={(e) => update("manufacturer_country", e.target.value)}
                placeholder="Masalan: O'zbekiston, Rossiya"
              />
            </div>

            {/* Unit */}
            <div className="space-y-2">
              <Label>O'lchov birligi</Label>
              <Select value={form.unit} onValueChange={(v) => update("unit", v)}>
                <SelectTrigger><SelectValue placeholder="Tanlang..." /></SelectTrigger>
                <SelectContent>
                  {UNITS.map((u) => (
                    <SelectItem key={u.value} value={u.value}>{u.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Min stock threshold */}
            <div className="space-y-2">
              <Label>Minimal zaxira miqdori</Label>
              <Input
                type="number"
                value={form.min_order_quantity}
                onChange={(e) => update("min_order_quantity", +e.target.value)}
                min={0}
              />
              <p className="text-xs text-muted-foreground">
                Zaxira shu miqdordan kam bo'lsa ogohlantiruv beriladi
              </p>
            </div>

            {/* Price */}
            <div className="space-y-2">
              <Label>Sotuv narxi (so'm) *</Label>
              <Input
                type="number"
                value={form.price}
                onChange={(e) => update("price", +e.target.value)}
                required
                min={0}
              />
            </div>

            {/* Stock: CREATE da kirish miqdori, EDIT da qo'shimcha kirim */}
            {!isEdit ? (
              <div className="space-y-2">
                <Label>Boshlang'ich kirish miqdori</Label>
                <Input
                  type="number"
                  value={form.stock_available}
                  onChange={(e) => update("stock_available", +e.target.value)}
                  min={0}
                  placeholder="0"
                />
                <p className="text-xs text-muted-foreground">
                  Hozirda omborga kiritilayotgan miqdor. Keyinchalik omborxona sahifasida tarix ko'riladi.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                <Label>Qo'shimcha kirim miqdori</Label>
                <div className="flex items-center gap-2">
                  <Input
                    type="number"
                    value={additionalQty}
                    onChange={(e) => setAdditionalQty(Math.max(0, +e.target.value))}
                    min={0}
                    placeholder="0"
                  />
                  <span className="text-sm text-muted-foreground whitespace-nowrap">{form.unit}</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Mavjud zaxira: <strong>{form.stock_available} {form.unit}</strong>.
                  Miqdor kiritsangiz omborga qo'shiladi, bo'sh qoldirsangiz zaxira o'zgarmaydi.
                </p>
              </div>
            )}

            {/* Batch number */}
            <div className="space-y-2">
              <Label>Partiya raqami</Label>
              <Input
                value={form.batch_number}
                onChange={(e) => update("batch_number", e.target.value)}
                placeholder="Masalan: 2024-001"
              />
            </div>

            {/* Expire date */}
            <div className="space-y-2">
              <Label>Yaroqlilik muddati</Label>
              <Input
                type="date"
                value={form.expire_date}
                onChange={(e) => update("expire_date", e.target.value)}
              />
            </div>

            {/* Storage temperature */}
            <div className="col-span-2 space-y-2">
              <Label>Saqlash harorati</Label>
              <Input
                value={form.storage_temperature}
                onChange={(e) => update("storage_temperature", e.target.value)}
                placeholder="Masalan: +2...+8°C"
              />
            </div>

            {/* Description */}
            <div className="col-span-2 space-y-2">
              <Label>Tavsifi</Label>
              <Textarea
                value={form.description}
                onChange={(e) => update("description", e.target.value)}
                placeholder="Dori haqida qisqacha..."
                rows={3}
              />
            </div>

            {/* Image upload */}
            <div className="col-span-2 space-y-2">
              <Label>Dori rasmi</Label>
              <input
                ref={imageInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleImageUpload(file);
                  e.target.value = "";
                }}
              />
              <div className="flex items-start gap-4">
                {/* Preview */}
                <div
                  className="relative w-28 h-28 rounded-lg border-2 border-dashed border-border bg-muted flex items-center justify-center overflow-hidden cursor-pointer hover:border-primary/50 transition-colors shrink-0"
                  onClick={() => imageInputRef.current?.click()}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const file = e.dataTransfer.files?.[0];
                    if (file) handleImageUpload(file);
                  }}
                >
                  {imageUploading ? (
                    <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
                  ) : form.image_url ? (
                    <img src={form.image_url} alt="Dori rasmi" className="w-full h-full object-cover" />
                  ) : (
                    <div className="flex flex-col items-center gap-1 text-muted-foreground">
                      <ImagePlus className="w-7 h-7" />
                      <span className="text-[10px] text-center">Rasm tanlang</span>
                    </div>
                  )}
                  {form.image_url && !imageUploading && (
                    <button
                      type="button"
                      className="absolute top-1 right-1 bg-destructive text-destructive-foreground rounded-full w-5 h-5 flex items-center justify-center hover:opacity-90"
                      onClick={(e) => { e.stopPropagation(); update("image_url", ""); }}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                {/* Right side */}
                <div className="flex-1 space-y-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={imageUploading}
                    onClick={() => imageInputRef.current?.click()}
                    className="w-full"
                  >
                    {imageUploading
                      ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Yuklanmoqda...</>
                      : <><ImagePlus className="w-4 h-4 mr-2" /> Rasm tanlash</>}
                  </Button>
                  <p className="text-xs text-muted-foreground">
                    JPEG, PNG, WebP — maksimal 5 MB.<br />
                    Rasmni shu yerga tortib tashlash ham mumkin.
                  </p>
                  {form.image_url && (
                    <p className="text-xs text-green-600 truncate">✓ Rasm yuklangan</p>
                  )}
                </div>
              </div>
            </div>

            {/* Publish toggle */}
            <div className="flex items-center gap-3 col-span-2">
              <Switch
                checked={form.is_published}
                onCheckedChange={(v) => update("is_published", v)}
              />
              <div>
                <Label>Marketplace'ga chiqarish</Label>
                <p className="text-xs text-muted-foreground">
                  Yoqilsa, dorixonalar bu dorini Marketplace'da ko'radi va buyurtma berishi mumkin
                </p>
              </div>
            </div>
          </div>

          <div className="flex gap-3 justify-end pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => { if (cameraActive) stopCamera(); onOpenChange(false); }}
            >
              Bekor qilish
            </Button>
            <Button type="submit" disabled={loading}>
              {loading ? "Saqlanmoqda..." : isEdit ? "Yangilash" : "Qo'shish"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default FactoryMedicineDialog;

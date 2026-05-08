import { useEffect, useState, useRef, useCallback } from "react";
import { useBarcodeScanner } from "@/hooks/useBarcodeScanner";
import { Html5Qrcode } from "html5-qrcode";
import { api, apiUrl, getToken } from "@/lib/api";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { ScanBarcode, Loader2, Camera, CameraOff, Usb, Bluetooth, ImagePlus, X } from "lucide-react";
import { parseBarcode, normalizeExpiry } from "@/lib/barcodeParser";
import type { Medicine } from "@/pages/Medicines";
import { useAuth } from "@/hooks/useAuth";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  medicine: Medicine | null;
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
  category: "",
  manufacturer: "",
  description: "",
  price: 0,
  cost_price: 0,
  stock_quantity: 0,
  min_stock_level: 10,
  unit: "dona",
  unit_quantity: "",
  barcode: "",
  expire_date: "",
  requires_prescription: false,
  storage_temperature: "",
  storage_room: "",
  storage_shelf: "",
  storage_row: "",
  pharmacy_id: "",
  branch_id: "",
  image_url: "",
};

const MedicineDialog = ({ open, onOpenChange, medicine, onSuccess }: Props) => {
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(false);
  const [imageUploading, setImageUploading] = useState(false);
  const [scanning, setScanning] = useState(false);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [lastScanInfo, setLastScanInfo] = useState<{ type: string; raw: string } | null>(null);
  const [pharmacies, setPharmacies] = useState<{ id: string; name: string }[]>([]);
  const [branches, setBranches] = useState<{ id: string; name: string }[]>([]);
  const { user, role } = useAuth();
  const { toast } = useToast();
  const isEdit = !!medicine;

  const barcodeInputRef = useRef<HTMLInputElement>(null);
  const html5ScannerRef = useRef<Html5Qrcode | null>(null);
  const cameraContainerId = "medicine-dialog-qr-reader";

  useEffect(() => {
    if (open) {
      if (role === "owner" || role === "admin") {
        api.get<any[]>("/pharmacies?limit=200").then((data) => {
          setPharmacies((data ?? []).filter((p: any) => p.is_active).map((p: any) => ({ id: p.id, name: p.name })));
        }).catch(() => {});
      } else if (user?.pharmacy_id) {
        api.get<any>(`/pharmacies/${user.pharmacy_id}`).then((p) => {
          setPharmacies(p ? [{ id: p.id, name: p.name }] : []);
        }).catch(() => setPharmacies([]));
      } else {
        setPharmacies([]);
      }
    }
  }, [open, role, user?.pharmacy_id]);

  useEffect(() => {
    if (medicine) {
      setForm({
        name: medicine.name,
        generic_name: medicine.generic_name || "",
        category: medicine.category || "",
        manufacturer: medicine.manufacturer || "",
        description: "",
        price: medicine.price,
        cost_price: medicine.cost_price,
        stock_quantity: medicine.stock_quantity,
        min_stock_level: medicine.min_stock_level,
        unit: medicine.unit,
        unit_quantity: (medicine as any).unit_quantity || "",
        barcode: medicine.barcode || "",
        expire_date: medicine.expire_date || "",
        requires_prescription: medicine.requires_prescription,
        storage_temperature: (medicine as any).storage_temperature || "",
        storage_room: medicine.storage_room || "",
        storage_shelf: medicine.storage_shelf || "",
        storage_row: medicine.storage_row || "",
        pharmacy_id: (medicine as any).pharmacy_id || "",
        branch_id: (medicine as any).branch_id || "",
        image_url: (medicine as any).image_url || "",
      });
    } else {
      setForm({ ...emptyForm, pharmacy_id: user?.pharmacy_id || "", branch_id: user?.branch_id || "" });
    }
    setLastScanInfo(null);
    setImageUploading(false);
  }, [medicine, open, user?.pharmacy_id, user?.branch_id]);

  useEffect(() => {
    if (!open) return;
    if (!form.pharmacy_id) {
      setBranches([]);
      if (!user?.branch_id) setForm((f) => ({ ...f, branch_id: "" }));
      return;
    }
    api.get<any[]>(`/branches?pharmacy_id=${form.pharmacy_id}&limit=500`)
      .then((data) => {
        setBranches((data ?? []).map((b) => ({ id: b.id, name: b.name })));
        if (user?.branch_id) {
          setForm((f) => ({ ...f, branch_id: user.branch_id! }));
        }
      })
      .catch(() => setBranches([]));
  }, [open, form.pharmacy_id, user?.branch_id]);

  // Stop camera when dialog closes
  useEffect(() => {
    if (!open && cameraActive) stopCamera();
  }, [open]);

  const applyParsedMedicine = useCallback((raw: string) => {
    const result = parseBarcode(raw);

    if (result.type === "medicine") {
      const d = result.data;
      setForm((f) => ({
        ...f,
        ...(d.barcode ? { barcode: d.barcode } : {}),
        ...(d.name ? { name: d.name } : {}),
        ...(d.generic_name ? { generic_name: d.generic_name } : {}),
        ...(d.manufacturer ? { manufacturer: d.manufacturer } : {}),
        ...(d.batch_number ? { description: `Partiya: ${d.batch_number}${f.description ? "\n" + f.description : ""}` } : {}),
        ...(d.expire_date ? { expire_date: normalizeExpiry(d.expire_date) } : {}),
        ...(d.storage_temperature ? { storage_temperature: d.storage_temperature } : {}),
        ...(d.price !== undefined ? { price: d.price } : {}),
      }));
      setLastScanInfo({ type: "medicine", raw: `${d.name || ""} ${d.barcode ? "| " + d.barcode : ""}`.trim() });
      toast({
        title: "Dori ma'lumotlari o'qildi",
        description: d.name || d.barcode || "Maydonlar to'ldirildi",
      });
      return;
    }

    if (result.type === "barcode") {
      setForm((f) => ({ ...f, barcode: result.barcode }));
      setLastScanInfo({ type: "barcode", raw: result.barcode });
      toast({ title: "Shtrix kod o'qildi", description: `Kod: ${result.barcode}` });
      return;
    }

    if (result.type === "prescription") {
      // Prescription scanned in medicine dialog — just grab barcode if present
      const id = result.data.prescriptionId;
      if (id) setForm((f) => ({ ...f, barcode: id }));
      setLastScanInfo({ type: "prescription", raw: "Elektron retsept skanerlandi" });
      toast({ title: "Retsept QR kodi", description: "Bu retsept QR kodi — barcode sifatida saqlandi", variant: "destructive" });
      return;
    }

    // Unknown — store as barcode
    setForm((f) => ({ ...f, barcode: raw.slice(0, 100) }));
    setLastScanInfo({ type: "unknown", raw: raw.slice(0, 60) });
    toast({ title: "Kod o'qildi", description: raw.slice(0, 60) });
  }, [toast]);

  // USB/Bluetooth/WiFi hardware scanner — dialog ochiq va scanning yoqilganda ishlaydi
  useBarcodeScanner(applyParsedMedicine, {
    enabled: open && scanning,
    minLength: 4,
    interceptInput: true,
  });

  const startCamera = async () => {
    try {
      // Html5Qrcode needs the element to exist in DOM
      await new Promise(r => setTimeout(r, 100));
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
        headers: {
          Authorization: `Bearer ${getToken() ?? ""}`,
        },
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cameraActive) await stopCamera();

    const resolvedPharmacyId = form.pharmacy_id || user?.pharmacy_id || null;
    if (!resolvedPharmacyId) {
      toast({ title: "Dorixonani tanlang", description: "Dori qaysi dorixonaga tegishli ekanini belgilang", variant: "destructive" });
      return;
    }

    setLoading(true);
    const payload = {
      ...form,
      expire_date: form.expire_date || null,
      unit_quantity: form.unit_quantity ? Number(form.unit_quantity) : null,
      pharmacy_id: resolvedPharmacyId,
      branch_id: user?.branch_id || form.branch_id || null,
    };

    try {
      if (isEdit) {
        await api.patch(`/medicines/${medicine.id}`, payload);
        toast({ title: "Yangilandi" });
      } else {
        await api.post("/medicines", payload);
        toast({ title: "Qo'shildi" });
      }
      onSuccess();
      onOpenChange(false);
    } catch (error: any) {
      toast({ title: "Xatolik", description: error.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const update = (field: string, value: any) => setForm((f) => ({ ...f, [field]: value }));

  const scanTypeColor: Record<string, string> = {
    medicine: "bg-green-100 text-green-700",
    barcode: "bg-blue-100 text-blue-700",
    prescription: "bg-orange-100 text-orange-700",
    unknown: "bg-gray-100 text-gray-600",
  };
  const scanTypeLabel: Record<string, string> = {
    medicine: "Dori ma'lumoti",
    barcode: "Shtrix kod",
    prescription: "Retsept",
    unknown: "Noma'lum format",
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v && cameraActive) stopCamera(); onOpenChange(v); }}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display">{isEdit ? "Dorini tahrirlash" : "Yangi dori qo'shish"}</DialogTitle>
        </DialogHeader>

        {/* ── Scanner panel ── */}
        <div className="rounded-lg border border-border bg-muted/30 space-y-3 p-3">
          {/* Toggle + status row */}
          <div className="flex items-center gap-3">
            <ScanBarcode className="w-5 h-5 text-primary shrink-0" />
            <div className="flex-1">
              <p className="text-sm font-medium">USB / Bluetooth skaner</p>
              <p className="text-xs text-muted-foreground">Dori qutisini skanerlang — maydonlar avtomatik to'ldiriladi</p>
            </div>
            <Switch checked={scanning} onCheckedChange={setScanning} />
          </div>

          {/* Hardware scanner indicators */}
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

          {/* Camera toggle */}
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
                : <><Camera className="w-3.5 h-3.5" /> Kamera bilan skanerlash</>
              }
            </Button>
            <span className="text-[11px] text-muted-foreground">
              QR kod, shtrix kod, barcha format qo'llab-quvvatlanadi
            </span>
          </div>

          {/* Camera preview */}
          {cameraActive && (
            <div className="rounded-lg overflow-hidden bg-black aspect-video relative">
              <div id={cameraContainerId} className="w-full h-full" />
            </div>
          )}

          {/* Last scan result */}
          {lastScanInfo && (
            <div className="flex items-center gap-2 bg-background rounded px-2 py-1.5 border">
              <Badge className={`${scanTypeColor[lastScanInfo.type] || "bg-gray-100"} text-[10px] shrink-0`}>
                {scanTypeLabel[lastScanInfo.type] || lastScanInfo.type}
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
            {/* Pharmacy */}
            <div className="col-span-2 space-y-2">
              <Label>Dorixona *</Label>
              <Select
                value={form.pharmacy_id}
                onValueChange={(v) => {
                  update("pharmacy_id", v);
                  if (!user?.branch_id) update("branch_id", "");
                }}
                disabled={role !== "owner" && role !== "admin"}
              >
                <SelectTrigger><SelectValue placeholder="Dorixonani tanlang..." /></SelectTrigger>
                <SelectContent>
                  {pharmacies.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            {/* Branch */}
            <div className="col-span-2 space-y-2">
              <Label>Filial (ixtiyoriy)</Label>
              <Select value={form.branch_id || "__none__"} onValueChange={(v) => update("branch_id", v === "__none__" ? "" : v)} disabled={!!user?.branch_id}>
                <SelectTrigger><SelectValue placeholder="Filialni tanlang..." /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">Bosh filial / Belgilanmagan</SelectItem>
                  {branches.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            {/* Barcode */}
            <div className="col-span-2 space-y-2">
              <Label>Shtrix kod / QR kod</Label>
              <Input
                ref={barcodeInputRef}
                value={form.barcode}
                onChange={(e) => update("barcode", e.target.value)}
                placeholder="Skanerlang yoki qo'lda kiriting..."
              />
            </div>

            {/* Name */}
            <div className="col-span-2 space-y-2">
              <Label>Nomi *</Label>
              <Input value={form.name} onChange={(e) => update("name", e.target.value)} required />
            </div>

            {/* Generic name */}
            <div className="space-y-2">
              <Label>Generik nomi</Label>
              <Input value={form.generic_name} onChange={(e) => update("generic_name", e.target.value)} />
            </div>

            {/* Category */}
            <div className="space-y-2">
              <Label>Kategoriya *</Label>
              <Select value={form.category} onValueChange={(v) => update("category", v)}>
                <SelectTrigger><SelectValue placeholder="Tanlang..." /></SelectTrigger>
                <SelectContent>
                  {CATEGORIES.map((c) => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            {/* Manufacturer */}
            <div className="space-y-2">
              <Label>Ishlab chiqaruvchi</Label>
              <Input value={form.manufacturer} onChange={(e) => update("manufacturer", e.target.value)} />
            </div>

            {/* Unit */}
            <div className="space-y-2">
              <Label>O'lchov birligi</Label>
              <Select value={form.unit} onValueChange={(v) => update("unit", v)}>
                <SelectTrigger><SelectValue placeholder="Tanlang..." /></SelectTrigger>
                <SelectContent>
                  {UNITS.map((u) => <SelectItem key={u.value} value={u.value}>{u.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            {/* Unit quantity */}
            <div className="space-y-2">
              <Label>Birlik miqdori (1 {UNITS.find(u => u.value === form.unit)?.label?.toLowerCase() || form.unit}da nechta)</Label>
              <Input
                type="number"
                value={form.unit_quantity}
                onChange={(e) => update("unit_quantity", e.target.value)}
                placeholder={
                  form.unit === "pachka" ? "Mas: 10 ta tabletka" :
                  form.unit === "blok" ? "Mas: 5 ta pachka" :
                  form.unit === "shprits" ? "Mas: 5 ta shprits" :
                  "Mas: 500, 10, 0.25"
                }
                step="any"
                min={0}
              />
            </div>

            {/* Prices */}
            <div className="space-y-2">
              <Label>Sotuv narxi *</Label>
              <Input type="number" value={form.price} onChange={(e) => update("price", +e.target.value)} required min={0} />
            </div>
            <div className="space-y-2">
              <Label>Tan narxi</Label>
              <Input type="number" value={form.cost_price} onChange={(e) => update("cost_price", +e.target.value)} min={0} />
            </div>

            {/* Stock */}
            <div className="space-y-2">
              <Label>Omborga kiritiladigan miqdor</Label>
              <Input type="number" value={form.stock_quantity} onChange={(e) => update("stock_quantity", +e.target.value)} min={0} />
            </div>
            <div className="space-y-2">
              <Label>Min qoldiq</Label>
              <Input type="number" value={form.min_stock_level} onChange={(e) => update("min_stock_level", +e.target.value)} min={0} />
            </div>

            {/* Expire date */}
            <div className="space-y-2">
              <Label>Yaroqlilik muddati</Label>
              <Input type="date" value={form.expire_date} onChange={(e) => update("expire_date", e.target.value)} />
            </div>

            {/* Storage temperature */}
            <div className="space-y-2">
              <Label>Saqlash harorati</Label>
              <Input value={form.storage_temperature} onChange={(e) => update("storage_temperature", e.target.value)} placeholder="Masalan: +2...+8°C" />
            </div>

            {/* Storage location */}
            <div className="col-span-2 space-y-2">
              <Label className="text-sm font-semibold">Joylashuv (ombordag o'rni)</Label>
              <div className="grid grid-cols-3 gap-3 p-3 rounded-lg border border-border bg-muted/20">
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Xona nomi / raqami</Label>
                  <Input
                    value={form.storage_room}
                    onChange={(e) => update("storage_room", e.target.value)}
                    placeholder="Mas: 1-xona, Asosiy zal"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Javon raqami</Label>
                  <Input
                    value={form.storage_shelf}
                    onChange={(e) => update("storage_shelf", e.target.value)}
                    placeholder="Mas: 1-javon, 3"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Qator / blok</Label>
                  <Input
                    value={form.storage_row}
                    onChange={(e) => update("storage_row", e.target.value)}
                    placeholder="Mas: A blok, 2-qator"
                  />
                </div>
              </div>
            </div>

            {/* Description */}
            <div className="col-span-2 space-y-2">
              <Label>Tavsifi</Label>
              <Textarea value={form.description} onChange={(e) => update("description", e.target.value)} placeholder="Dori haqida qisqacha..." rows={3} />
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
                  onDragOver={(e) => { e.preventDefault(); }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const file = e.dataTransfer.files?.[0];
                    if (file) handleImageUpload(file);
                  }}
                >
                  {imageUploading ? (
                    <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
                  ) : form.image_url ? (
                    <img
                      src={form.image_url}
                      alt="Dori rasmi"
                      className="w-full h-full object-cover"
                    />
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

                {/* Right side: actions */}
                <div className="flex-1 space-y-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={imageUploading}
                    onClick={() => imageInputRef.current?.click()}
                    className="w-full"
                  >
                    {imageUploading ? (
                      <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Yuklanmoqda...</>
                    ) : (
                      <><ImagePlus className="w-4 h-4 mr-2" /> Rasm tanlash</>
                    )}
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

            {/* Prescription toggle */}
            <div className="flex items-center gap-3 col-span-2">
              <Switch
                checked={form.requires_prescription}
                onCheckedChange={(v) => update("requires_prescription", v)}
              />
              <Label>Retsept talab qiladi</Label>
            </div>
          </div>

          <div className="flex gap-3 justify-end pt-2">
            <Button type="button" variant="outline" onClick={() => { if (cameraActive) stopCamera(); onOpenChange(false); }}>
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

export default MedicineDialog;

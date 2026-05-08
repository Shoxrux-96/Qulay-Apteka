import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Search, Loader2, CheckCircle2 } from "lucide-react";
import LocationPicker from "./LocationPicker";

const UZ_REGIONS: Record<string, string[]> = {
  "Toshkent shahri": [
    "Bektemir tumani","Chilonzor tumani","Yashnobod tumani","Mirobod tumani",
    "Mirzo Ulug\u02BBbek tumani","Sergeli tumani","Shayxontohur tumani","Olmazor tumani",
    "Uchtepa tumani","Yakkasaroy tumani","Yunusobod tumani","Yangihayot tumani",
  ],
  "Toshkent viloyati": [
    "Bekobod tumani","Bo\u02BBstonliq tumani","Bo\u02BBka tumani","Chinoz tumani",
    "Qibray tumani","Ohangaron tumani","Oqqo\u02BBrg\u02BBon tumani","Parkent tumani",
    "Piskent tumani","Quyi Chirchiq tumani","O\u02BBrta Chirchiq tumani",
    "Yangiy o\u02BBl tumani","Yuqori Chirchiq tumani","Zangiota tumani",
  ],
  "Andijon viloyati": [
    "Andijon tumani","Asaka tumani","Baliqchi tumani","Bo\u2018ston tumani",
    "Buloqboshi tumani","Izboskan tumani","Jalaquduq tumani","Xo\u02BBjaobod tumani",
    "Qo\u02BBrg\u02BBontepa tumani","Marhamat tumani","Oltinko\u02BBl tumani",
    "Paxtaobod tumani","Shahrixon tumani","Ulug\u02BBnor tumani",
  ],
  "Farg\u02BBona viloyati": [
    "Oltiariq tumani","Bag\u02BBdod tumani","Beshariq tumani","Buvayda tumani",
    "Dang\u02BBara tumani","Farg\u02BBona tumani","Furqat tumani","Qo\u02BBshtepa tumani",
    "Quva tumani","Rishton tumani","So\u02BBx tumani","Toshloq tumani",
    "Uchko\u02BBprik tumani","O\u02BBzbekiston tumani","Yozyovon tumani",
  ],
  "Namangan viloyati": [
    "Chortoq tumani","Chust tumani","Kosonsoy tumani","Mingbuloq tumani",
    "Namangan tumani","Norin tumani","Pop tumani","To\u02BBraqo\u02BBrg\u02BBon tumani",
    "Uchqo\u02BBrg\u02BBon tumani","Uychi tumani","Yanqiqo\u02BBrg\u02BBon tumani",
  ],
  "Sirdaryo viloyati": [
    "Oqoltin tumani","Boyovut tumani","Guliston tumani","Xovos tumani",
    "Mirzaobod tumani","Sayxunobod tumani","Sardoba tumani","Sirdaryo tumani",
  ],
  "Jizzax viloyati": [
    "Arnasoy tumani","Baxmal tumani","Do\u02BBstlik tumani","Forish tumani",
    "G\u02BBallaorol tumani","Sharof Rashidov tumani","Mirzacho\u02BBl tumani",
    "Paxtakor tumani","Yangiobod tumani","Zomin tumani","Zafarobod tumani","Zarbdor tumani",
  ],
  "Samarqand viloyati": [
    "Bulung\u02BBur tumani","Ishtixon tumani","Jomboy tumani","Kattaqo\u02BBrg\u02BBon tumani",
    "Qo\u02BBshrabot tumani","Narpay tumani","Nurobod tumani","Oqdaryo tumani",
    "Paxtachi tumani","Payariq tumani","Pastdarg\u02BBom tumani","Samarqand tumani",
    "Toyloq tumani","Urgut tumani",
  ],
  "Qashqadaryo viloyati": [
    "Chiroqchi tumani","Dehqonobod tumani","G\u02BBuzor tumani","Qamashi tumani",
    "Qarshi tumani","Koson tumani","Kasbi tumani","Kitob tumani","Mirishkor tumani",
    "Muborak tumani","Nishon tumani","Shahrisabz tumani","Yakkabog\u02BB tumani","Ko\u02BBkdala tumani",
  ],
  "Surxondaryo viloyati": [
    "Angor tumani","Boysun tumani","Denov tumani","Jarqo\u02BBrg\u02BBon tumani",
    "Qiziriq tumani","Qumqo\u02BBrg\u02BBon tumani","Muzrabot tumani","Oltinsoy tumani",
    "Sariosiyo tumani","Sherobod tumani","Sho\u02BBrchi tumani","Termiz tumani",
    "Uzun tumani","Bandixon tumani",
  ],
  "Buxoro viloyati": [
    "Olot tumani","Buxoro tumani","G\u02BBijduvon tumani","Jondor tumani","Kogon tumani",
    "Qorako\u02BBl tumani","Qorovulbozor tumani","Peshku tumani","Romitan tumani",
    "Shofirkon tumani","Vobkent tumani",
  ],
  "Navoiy viloyati": [
    "Konimex tumani","Karmana tumani","Qiziltepa tumani","Xatirchi tumani",
    "Navbahor tumani","Nurota tumani","Tomdi tumani","Uchquduq tumani",
  ],
  "Xorazm viloyati": [
    "Bog\u02BBot tumani","Gurlan tumani","Xonqa tumani","Hazorasp tumani","Xiva tumani",
    "Qo\u02BBshko\u02BBpir tumani","Shovot tumani","Urganch tumani","Yangiariq tumani",
    "Yangibozor tumani","Tuproqqal\u02BFa tumani","Xiva shahri","Urganch shahri",
  ],
  "Qoraqalpog\u02BBiston": [
    "Amudaryo tumani","Beruniy tumani","Chimboy tumani","Ellikqal\u02BFa tumani",
    "Kegeyli tumani","Mo\u02BBynoq tumani","Nukus tumani","Qanliko\u02BBl tumani",
    "Qo\u02BBng\u02BBirot tumani","Qarao\u02BBzak tumani","Shumanay tumani",
    "Taxtako\u02BBpir tumani","To\u02BBrtko\u02BBl tumani","Xo\u02BBjayli tumani",
    "Taxiatosh tumani","Bo\u02BBzatov tumani",
  ],
};

const REGION_NAMES = Object.keys(UZ_REGIONS);

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  branch: any;
  onSuccess: () => void;
}

const EMPTY = {
  name: "", pharmacy_id: "", address: "", phone: "", stir: "",
  region_name: "", district_name: "", is_active: true,
  latitude: null as number | null, longitude: null as number | null,
};

const BranchDialog = ({ open, onOpenChange, branch, onSuccess }: Props) => {
  const { toast } = useToast();
  const [form, setForm] = useState({ ...EMPTY });
  const [stirSearch, setStirSearch] = useState("");
  const [foundPharmacy, setFoundPharmacy] = useState<{ id: string; name: string; inn: string } | null>(null);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    if (branch) {
      setForm({
        name: branch.name || "",
        pharmacy_id: branch.pharmacy_id || "",
        address: branch.address || "",
        phone: branch.phone || "",
        stir: branch.stir || "",
        region_name: branch.region_name || "",
        district_name: branch.district_name || "",
        is_active: branch.is_active ?? true,
        latitude: branch.latitude ?? null,
        longitude: branch.longitude ?? null,
      });
      // Tahrirda dorixona ma'lumotini yuklash
      if (branch.pharmacy_id) {
        api.get<any[]>("/pharmacies?limit=500").then((data) => {
          const p = (data ?? []).find((x: any) => x.id === branch.pharmacy_id);
          if (p) setFoundPharmacy({ id: p.id, name: p.name, inn: p.inn || "" });
        }).catch(() => {});
      }
    } else {
      setForm({ ...EMPTY });
      setFoundPharmacy(null);
      setStirSearch("");
    }
  }, [branch, open]);

  const searchByStir = async () => {
    const q = stirSearch.trim();
    if (!q) return;
    setSearching(true);
    setFoundPharmacy(null);
    try {
      const data = await api.get<any[]>("/pharmacies?limit=500");
      const found = (data ?? []).find((p: any) => p.inn === q);
      if (found) {
        setFoundPharmacy({ id: found.id, name: found.name, inn: found.inn });
        setForm((f) => ({ ...f, pharmacy_id: found.id }));
        toast({ title: `Topildi: ${found.name}` });
      } else {
        toast({ title: "Topilmadi", description: "Bu STIR bo'yicha dorixona topilmadi", variant: "destructive" });
      }
    } catch {
      toast({ title: "Xatolik", variant: "destructive" });
    } finally {
      setSearching(false);
    }
  };

  const update = (key: string, value: any) => setForm((f) => ({ ...f, [key]: value }));

  const districts = form.region_name ? (UZ_REGIONS[form.region_name] ?? []) : [];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const n = (v: string) => v.trim() || null;
    const payload = {
      name: form.name,
      pharmacy_id: form.pharmacy_id,
      phone: n(form.phone),
      address: n(form.address),
      stir: n(form.stir),
      region_name: n(form.region_name),
      district_name: n(form.district_name),
      latitude: form.latitude,
      longitude: form.longitude,
      is_active: form.is_active,
    };
    try {
      if (branch) await api.patch(`/branches/${branch.id}`, payload);
      else await api.post("/branches", payload);
      toast({ title: branch ? "Yangilandi" : "Qo'shildi" });
      onOpenChange(false);
      onSuccess();
    } catch (e: any) {
      toast({ title: "Xatolik", description: e.message, variant: "destructive" });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{branch ? "Filialni tahrirlash" : "Yangi filial"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="grid grid-cols-2 gap-4">

          {/* Dorixona — STIR orqali qidirish */}
          <div className="col-span-2 space-y-2">
            <Label>Dorixona (STIR bo'yicha) *</Label>
            <div className="flex gap-2">
              <Input
                value={stirSearch}
                onChange={(e) => setStirSearch(e.target.value.replace(/\D/g, "").slice(0, 9))}
                placeholder="Dorixona STIR raqami (9 ta raqam)"
                maxLength={9}
                onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), searchByStir())}
              />
              <Button type="button" variant="outline" onClick={searchByStir} disabled={searching}>
                {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              </Button>
            </div>
            {foundPharmacy && (
              <div className="flex items-center gap-2 text-sm text-green-700 bg-green-50 border border-green-200 rounded-md px-3 py-2">
                <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                <span><strong>{foundPharmacy.name}</strong> (STIR: {foundPharmacy.inn})</span>
              </div>
            )}
            {!foundPharmacy && form.pharmacy_id && (
              <p className="text-xs text-muted-foreground">Dorixona tanlangan (ID: {form.pharmacy_id})</p>
            )}
          </div>

          {/* Filial nomi */}
          <div className="space-y-2">
            <Label>Filial nomi *</Label>
            <Input value={form.name} onChange={(e) => update("name", e.target.value)} required />
          </div>

          {/* Telefon */}
          <div className="space-y-2">
            <Label>Telefon</Label>
            <Input value={form.phone} onChange={(e) => update("phone", e.target.value)} />
          </div>

          {/* STIR */}
          <div className="space-y-2">
            <Label>STIR (INN)</Label>
            <Input
              value={form.stir}
              onChange={(e) => {
                const val = e.target.value.replace(/\D/g, "").slice(0, 9);
                update("stir", val);
              }}
              placeholder="9 ta raqam"
              maxLength={9}
            />
          </div>

          {/* Viloyat */}
          <div className="space-y-2">
            <Label>Viloyat</Label>
            <Select
              value={form.region_name}
              onValueChange={(v) => { update("region_name", v); update("district_name", ""); }}
            >
              <SelectTrigger><SelectValue placeholder="Tanlang" /></SelectTrigger>
              <SelectContent>
                {REGION_NAMES.map((r) => (
                  <SelectItem key={r} value={r}>{r}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Tuman */}
          <div className="space-y-2">
            <Label>Tuman</Label>
            <Select
              value={form.district_name}
              onValueChange={(v) => update("district_name", v)}
              disabled={!form.region_name}
            >
              <SelectTrigger>
                <SelectValue placeholder={form.region_name ? "Tanlang" : "Avval viloyat tanlang"} />
              </SelectTrigger>
              <SelectContent>
                {districts.map((d) => (
                  <SelectItem key={d} value={d}>{d}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Manzil */}
          <div className="col-span-2 space-y-2">
            <Label>Manzil</Label>
            <Input
              value={form.address}
              onChange={(e) => update("address", e.target.value)}
              placeholder="Mahalla, ko'cha, uy raqami"
            />
          </div>

          {/* Lokatsiya */}
          <div className="col-span-2 space-y-2">
            <Label>Lokatsiya (xaritadan belgilang)</Label>
            <LocationPicker
              latitude={form.latitude}
              longitude={form.longitude}
              onChange={(lat, lng) => { update("latitude", lat); update("longitude", lng); }}
            />
            {form.latitude && form.longitude && (
              <p className="text-xs text-muted-foreground">
                Lat: {form.latitude.toFixed(6)}, Lng: {form.longitude.toFixed(6)}
              </p>
            )}
          </div>

          <div className="col-span-2">
            <Button type="submit" className="w-full">
              {branch ? "Saqlash" : "Qo'shish"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default BranchDialog;

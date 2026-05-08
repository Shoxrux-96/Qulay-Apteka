import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import LocationPicker from "./LocationPicker";

// Static Uzbekistan regions & districts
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
  factory: any;
  onSuccess: () => void;
}

const EMPTY: any = {
  name: "", inn: "", license: "", country: "", manufacturer_mark: "",
  director_name: "", phone: "", address: "",
  region_name: "", district_name: "",
  tariff_plan_id: "",
  type: "factory", latitude: null, longitude: null, is_active: true,
};

const FactoryDialog = ({ open, onOpenChange, factory, onSuccess }: Props) => {
  const { toast } = useToast();
  const [tariffs, setTariffs] = useState<any[]>([]);
  const [form, setForm] = useState({ ...EMPTY });

  useEffect(() => {
    api.get<any[]>("/tariffs").then((d) => setTariffs(d ?? [])).catch(() => {});
  }, []);

  useEffect(() => {
    if (factory) {
      setForm({
        name: factory.name || "",
        inn: factory.inn || "",
        license: factory.license || "",
        country: factory.country || "",
        manufacturer_mark: factory.manufacturer_mark || "",
        director_name: factory.director_name || "",
        phone: factory.phone || "",
        address: factory.address || "",
        region_name: factory.region_name || "",
        district_name: factory.district_name || "",
        tariff_plan_id: factory.tariff_plan_id || "",
        type: factory.type || "factory",
        latitude: factory.latitude ?? null,
        longitude: factory.longitude ?? null,
        is_active: factory.is_active ?? true,
      });
    } else {
      setForm({ ...EMPTY });
    }
  }, [factory, open]);

  const update = (key: string, value: any) => setForm((f: any) => ({ ...f, [key]: value }));

  const districts = form.region_name ? (UZ_REGIONS[form.region_name] ?? []) : [];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const n = (v: string) => v.trim() || null;
    const payload = {
      name: form.name,
      type: form.type,
      inn: n(form.inn),
      license: n(form.license),
      country: n(form.country),
      manufacturer_mark: n(form.manufacturer_mark),
      director_name: n(form.director_name),
      phone: n(form.phone),
      address: n(form.address),
      region_name: n(form.region_name),
      district_name: n(form.district_name),
      tariff_plan_id: form.tariff_plan_id || null,
      latitude: form.latitude,
      longitude: form.longitude,
      is_active: form.is_active,
    };
    try {
      if (factory) await api.patch(`/factories/${factory.id}`, payload);
      else await api.post("/factories", payload);
      toast({ title: factory ? "Yangilandi" : "Qo'shildi" });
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
          <DialogTitle>{factory ? "Tahrirlash" : "Yangi zavod / distributor"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="grid grid-cols-2 gap-4">

          {/* Turi */}
          <div className="space-y-2">
            <Label>Turi *</Label>
            <Select value={form.type} onValueChange={(v) => update("type", v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="factory">Zavod</SelectItem>
                <SelectItem value="distributor">Distributor</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Nomi */}
          <div className="space-y-2">
            <Label>Nomi *</Label>
            <Input value={form.name} onChange={(e) => update("name", e.target.value)} required />
          </div>

          {/* INN */}
          <div className="space-y-2">
            <Label>INN</Label>
            <Input value={form.inn} onChange={(e) => update("inn", e.target.value)} placeholder="123456789" />
          </div>

          {/* Litsenziya */}
          <div className="space-y-2">
            <Label>Litsenziya</Label>
            <Input value={form.license} onChange={(e) => update("license", e.target.value)} />
          </div>

          {/* Tarif reja */}
          <div className="space-y-2">
            <Label>Tarif reja</Label>
            <Select value={form.tariff_plan_id} onValueChange={(v) => update("tariff_plan_id", v)}>
              <SelectTrigger><SelectValue placeholder="Tanlang" /></SelectTrigger>
              <SelectContent>
                {tariffs.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.name} — {Number(t.price).toLocaleString()} so'm
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Davlat */}
          <div className="space-y-2">
            <Label>Davlat</Label>
            <Input value={form.country} onChange={(e) => update("country", e.target.value)} placeholder="O'zbekiston" />
          </div>

          {/* Ishlab chiqaruvchi belgisi */}
          <div className="space-y-2">
            <Label>Ishlab chiqaruvchi belgisi</Label>
            <Input value={form.manufacturer_mark} onChange={(e) => update("manufacturer_mark", e.target.value)} />
          </div>

          {/* Direktor */}
          <div className="space-y-2">
            <Label>Direktor ismi</Label>
            <Input value={form.director_name} onChange={(e) => update("director_name", e.target.value)} />
          </div>

          {/* Telefon */}
          <div className="space-y-2">
            <Label>Telefon</Label>
            <Input value={form.phone} onChange={(e) => update("phone", e.target.value)} />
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
              {factory ? "Saqlash" : "Qo'shish"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default FactoryDialog;

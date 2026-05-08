import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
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
    "Yangiyoʻl tumani","Yuqori Chirchiq tumani","Zangiota tumani",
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
    "Uchqo\u02BBrg\u02BBon tumani","Uychi tumani","Yangiqo\u02BBrg\u02BBon tumani",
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
  pharmacy: any;
  onSuccess: () => void;
}

const EMPTY = {
  name: "", inn: "",
  director_name: "", director_phone: "", address: "",
  region_name: "", district_name: "", tariff_plan_id: "",
  latitude: null as number | null, longitude: null as number | null,
  is_active: true,
};

const PharmacyDialog = ({ open, onOpenChange, pharmacy, onSuccess }: Props) => {
  const { toast } = useToast();
  const [tariffs, setTariffs] = useState<any[]>([]);
  const [form, setForm] = useState({ ...EMPTY });

  useEffect(() => {
    api.get<any[]>("/tariffs").then((data) => setTariffs(data ?? [])).catch(() => {});
  }, []);

  useEffect(() => {
    if (pharmacy) {
      setForm({
        name: pharmacy.name || "",
        inn: pharmacy.inn || "",
        director_name: pharmacy.director_name || "",
        director_phone: pharmacy.director_phone || "",
        address: pharmacy.address || "",
        region_name: pharmacy.region_name || "",
        district_name: pharmacy.district_name || "",
        tariff_plan_id: pharmacy.tariff_plan_id || "",
        latitude: pharmacy.latitude ?? null,
        longitude: pharmacy.longitude ?? null,
        is_active: pharmacy.is_active ?? true,
      });
    } else {
      setForm({ ...EMPTY });
    }
  }, [pharmacy, open]);

  const update = (key: string, value: any) => setForm((f) => ({ ...f, [key]: value }));

  const districts = form.region_name ? (UZ_REGIONS[form.region_name] ?? []) : [];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const n = (v: string) => v.trim() || null;

    const selectedTariff = tariffs.find((t) => t.id === form.tariff_plan_id);

    const payload: any = {
      name: form.name,
      inn: n(form.inn),
      director_name: n(form.director_name),
      director_phone: n(form.director_phone),
      address: n(form.address),
      region_name: n(form.region_name),
      district_name: n(form.district_name),
      tariff_plan_id: form.tariff_plan_id || null,
      latitude: form.latitude,
      longitude: form.longitude,
      is_active: form.is_active,
    };

    if (form.tariff_plan_id && selectedTariff) {
      const isNewTariff = !pharmacy || pharmacy.tariff_plan_id !== form.tariff_plan_id;
      if (isNewTariff) {
        const now = new Date();
        const end = new Date(now);
        end.setDate(end.getDate() + selectedTariff.duration_days);
        payload.subscription_start = now.toISOString().slice(0, 10);
        payload.subscription_end = end.toISOString().slice(0, 10);
      }
    } else {
      payload.subscription_start = null;
      payload.subscription_end = null;
    }

    try {
      if (pharmacy) await api.patch(`/pharmacies/${pharmacy.id}`, payload);
      else await api.post("/pharmacies", payload);
      toast({ title: pharmacy ? "Yangilandi" : "Qo'shildi" });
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
          <DialogTitle>{pharmacy ? "Dorixonani tahrirlash" : "Yangi dorixona"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="grid grid-cols-2 gap-4">

          <div className="space-y-2">
            <Label>Dorixona nomi *</Label>
            <Input value={form.name} onChange={(e) => update("name", e.target.value)} required />
          </div>
          <div className="space-y-2">
            <Label>STIR (INN)</Label>
            <Input
              value={form.inn}
              onChange={(e) => {
                const val = e.target.value.replace(/\D/g, "").slice(0, 9);
                update("inn", val);
              }}
              placeholder="9 ta raqam"
              maxLength={9}
            />
          </div>

          <div className="space-y-2">
            <Label>Direktor ismi</Label>
            <Input value={form.director_name} onChange={(e) => update("director_name", e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Direktor telefoni</Label>
            <Input value={form.director_phone} onChange={(e) => update("director_phone", e.target.value)} />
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

          <div className="col-span-2 space-y-2">
            <Label>Manzil</Label>
            <Input value={form.address} onChange={(e) => update("address", e.target.value)} placeholder="Mahalla, ko'cha, uy raqami" />
          </div>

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

          <div className="flex items-end">
            <Button type="submit" className="w-full">{pharmacy ? "Saqlash" : "Qo'shish"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default PharmacyDialog;

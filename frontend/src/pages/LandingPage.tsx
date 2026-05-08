import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import logoImage from "@/assets/logo.png";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Search,
  MapPin,
  Phone,
  Clock,
  Pill,
  ChevronRight,
  Newspaper,
  Scale,
  Megaphone,
  Mail,
  Navigation,
  Loader2,
  Star,
  Building2,
  BarChart3,
  Users,
  ShieldCheck,
  Boxes,
  FileText,
  ArrowLeft,
  Thermometer,
  Calendar,
  Factory,
  Tag,
  Package,
} from "lucide-react";
import { apiUrl } from "@/lib/api";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png",
  iconUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png",
  shadowUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png",
});

const REGIONS_DISTRICTS: Record<string, string[]> = {
  "Toshkent shahri": ["Bektemir tumani","Chilonzor tumani","Yashnobod tumani","Mirobod tumani","Mirzo Ulugʻbek tumani","Sergeli tumani","Shayxontohur tumani","Olmazor tumani","Uchtepa tumani","Yakkasaroy tumani","Yunusobod tumani","Yangihayot tumani"],
  "Xorazm viloyati": ["Bogʻot tumani","Gurlan tumani","Xonqa tumani","Hazorasp tumani","Xiva tumani","Qoʻshkoʻpir tumani","Shovot tumani","Urganch tumani","Yangiariq tumani","Yangibozor tumani","Tuproqqalʼa tumani","Xiva shahri","Urganch shahri"],
  "Qoraqalpogʻiston": ["Amudaryo tumani","Beruniy tumani","Chimboy tumani","Ellikqalʼa tumani","Kegeyli tumani","Moʻynoq tumani","Nukus tumani","Qanlikoʻl tumani","Qoʻngʻirot tumani","Qoraoʻzak tumani","Shumanay tumani","Taxtakoʻpir tumani","Toʻrtkoʻl tumani","Xoʻjayli tumani","Taxiatosh tumani","Boʻzatov tumani"],
  "Andijon viloyati": ["Andijon tumani","Asaka tumani","Baliqchi tumani","Bo'ston tumani","Buloqboshi tumani","Izboskan tumani","Jalaquduq tumani","Xoʻjaobod tumani","Qoʻrgʻontepa tumani","Marhamat tumani","Oltinkoʻl tumani","Paxtaobod tumani","Shahrixon tumani","Ulugʻnor tumani"],
  "Fargʻona viloyati": ["Oltiariq tumani","Bagʻdod tumani","Beshariq tumani","Buvayda tumani","Dangʻara tumani","Fargʻona tumani","Furqat tumani","Qoʻshtepa tumani","Quva tumani","Rishton tumani","Soʻx tumani","Toshloq tumani","Uchkoʻprik tumani","Oʻzbekiston tumani","Yozyovon tumani"],
  "Namangan viloyati": ["Chortoq tumani","Chust tumani","Kosonsoy tumani","Mingbuloq tumani","Namangan tumani","Norin tumani","Pop tumani","Toʻraqoʻrgʻon tumani","Uchqoʻrgʻon tumani","Uychi tumani","Yangiqoʻrgʻon tumani"],
  "Toshkent viloyati": ["Bekobod tumani","Boʻstonliq tumani","Boʻka tumani","Chinoz tumani","Qibray tumani","Ohangaron tumani","Oqqoʻrgʻon tumani","Parkent tumani","Piskent tumani","Quyi Chirchiq tumani","Oʻrta Chirchiq tumani","Yangiyoʻl tumani","Yuqori Chirchiq tumani","Zangiota tumani"],
  "Sirdaryo viloyati": ["Oqoltin tumani","Boyovut tumani","Guliston tumani","Xovos tumani","Mirzaobod tumani","Sayxunobod tumani","Sardoba tumani","Sirdaryo tumani"],
  "Jizzax viloyati": ["Arnasoy tumani","Baxmal tumani","Doʻstlik tumani","Forish tumani","Gʻallaorol tumani","Sharof Rashidov tumani","Mirzachoʻl tumani","Paxtakor tumani","Yangiobod tumani","Zomin tumani","Zafarobod tumani","Zarbdor tumani"],
  "Surxondaryo viloyati": ["Angor tumani","Boysun tumani","Denov tumani","Jarqoʻrgʻon tumani","Qiziriq tumani","Qumqoʻrgʻon tumani","Muzrabot tumani","Oltinsoy tumani","Sariosiyo tumani","Sherobod tumani","Shoʻrchi tumani","Termiz tumani","Uzun tumani","Bandixon tumani"],
  "Qashqadaryo viloyati": ["Chiroqchi tumani","Dehqonobod tumani","Gʻuzor tumani","Qamashi tumani","Qarshi tumani","Koson tumani","Kasbi tumani","Kitob tumani","Mirishkor tumani","Muborak tumani","Nishon tumani","Shahrisabz tumani","Yakkabogʻ tumani","Koʻkdala tumani"],
  "Samarqand viloyati": ["Bulungʻur tumani","Ishtixon tumani","Jomboy tumani","Kattaqoʻrgʻon tumani","Qoʻshrabot tumani","Narpay tumani","Nurobod tumani","Oqdaryo tumani","Paxtachi tumani","Payariq tumani","Pastdargʻom tumani","Samarqand tumani","Toyloq tumani","Urgut tumani"],
  "Buxoro viloyati": ["Olot tumani","Buxoro tumani","Gʻijduvon tumani","Jondor tumani","Kogon tumani","Qorakoʻl tumani","Qorovulbozor tumani","Peshku tumani","Romitan tumani","Shofirkon tumani","Vobkent tumani"],
  "Navoiy viloyati": ["Konimex tumani","Karmana tumani","Qiziltepa tumani","Xatirchi tumani","Navbahor tumani","Nurota tumani","Tomdi tumani","Uchquduq tumani"],
};

const REGION_NAMES = Object.keys(REGIONS_DISTRICTS);

interface MedicineResult {
  id: string;
  name: string;
  generic_name: string;
  price: number;
  stock_quantity: number;
  unit: string;
  category: string;
  manufacturer: string;
  description: string;
  expire_date: string | null;
  barcode: string;
  storage_temperature: string;
  requires_prescription: boolean;
  pharmacy_name: string;
  pharmacy_address: string;
  pharmacy_phone: string | null;
  pharmacy_latitude: number | null;
  pharmacy_longitude: number | null;
  pharmacy_inn: string;
  pharmacy_region: string | null;
  pharmacy_district: string | null;
}

const formatPrice = (n: number) =>
  new Intl.NumberFormat("uz-UZ").format(n) + " so'm";

const NEWS_ITEMS = [
  { icon: Megaphone, tag: "E'lon", title: "2026-yil 1-martdan boshlab barcha dorixonalar elektron retsept tizimiga o'tadi", date: "10.02.2026" },
  { icon: Newspaper, tag: "Yangilik", title: "O'zbekistonda mahalliy farmatsevtika ishlab chiqarish 35% ga oshdi", date: "08.02.2026" },
  { icon: Scale, tag: "Qonun", title: "Dori vositalari narxlarini tartibga solish to'g'risida yangi qaror qabul qilindi", date: "05.02.2026" },
  { icon: Newspaper, tag: "Yangilik", title: "Mintaqalarda yangi zamonaviy dorixonalar ochildi — aholiga qulay xizmat", date: "01.02.2026" },
];

const CRM_FEATURES = [
  { icon: Pill, title: "Dori boshqaruvi", desc: "Barcha dorilarni kategoriya, shtrix-kod, yaroqlilik muddati va narx bo'yicha to'liq boshqaring. QR/barcode skaner orqali tezkor kiritish." },
  { icon: Boxes, title: "Ombor nazorati", desc: "Real vaqtda ombor qoldig'ini kuzating. Minimal zaxira chegarasi belgilang va dori tugashi haqida ogohlantirishlar oling." },
  { icon: BarChart3, title: "Sotuv va hisobotlar", desc: "Kunlik, haftalik va oylik sotuv hisobotlari. Foyda va zarar tahlili, eng ko'p sotilgan dorilar statistikasi." },
  { icon: Users, title: "Xodimlar boshqaruvi", desc: "Farmatsevt va admin rollarini belgilang. Har bir xodimning faoliyatini kuzating va nazorat qiling." },
  { icon: Building2, title: "Filiallar tizimi", desc: "Bir nechta filiallarni bitta tizimdan boshqaring. Har bir filial uchun alohida ombor va sotuv hisoboti." },
  { icon: ShieldCheck, title: "Xavfsizlik va nazorat", desc: "Ma'lumotlar shifrlangan holda saqlanadi. Foydalanuvchi harakatlari logi va ruxsat tizimi." },
  { icon: FileText, title: "Retsept nazorati", desc: "Retsept talab qilinadigan dorilarni belgilang va sotuvda nazorat qiling." },
  { icon: Star, title: "Qulay interfeys", desc: "Oddiy va tushunarli interfeys — texnik bilim talab qilmaydi. Mobil va kompyuterda ishlaydi." },
];

const LandingPage = () => {
  const navigate = useNavigate();
  const [regionName, setRegionName] = useState("");
  const [districtName, setDistrictName] = useState("");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<MedicineResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedMed, setSelectedMed] = useState<MedicineResult | null>(null);
  const [userLocation, setUserLocation] = useState<[number, number] | null>(null);
  const [pharmacyCount, setPharmacyCount] = useState(0);
  const [medicineCount, setMedicineCount] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);

  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);

  const filteredDistricts = regionName ? (REGIONS_DISTRICTS[regionName] || []) : [];

  useEffect(() => {
    fetch(apiUrl("/public/stats"))
      .then((r) => r.json())
      .then((d) => {
        if (d.medicine_count !== undefined) setMedicineCount(d.medicine_count);
        if (d.pharmacy_count !== undefined) setPharmacyCount(d.pharmacy_count);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    navigator.geolocation?.getCurrentPosition(
      (pos) => setUserLocation([pos.coords.latitude, pos.coords.longitude]),
      () => {},
      { enableHighAccuracy: true, timeout: 5000 }
    );
  }, []);

  const handleSearch = async () => {
    if (!query || query.length < 2) return;
    setLoading(true);
    setSelectedMed(null);
    setModalOpen(true);

    try {
      const params = new URLSearchParams({ search: query, limit: "100" });
      if (regionName) params.set("region_name", regionName);
      if (districtName) params.set("district_name", districtName);
      const res = await fetch(apiUrl(`/public/medicines?${params.toString()}`));
      const json = await res.json();
      setResults(Array.isArray(json) ? json : []);
    } catch {
      setResults([]);
    } finally {
      setLoading(false);
    }
  };

  const getDistance = (lat: number | null, lng: number | null): string | null => {
    if (!userLocation || !lat || !lng) return null;
    const R = 6371;
    const dLat = ((lat - userLocation[0]) * Math.PI) / 180;
    const dLng = ((lng - userLocation[1]) * Math.PI) / 180;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos((userLocation[0] * Math.PI) / 180) * Math.cos((lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const d = R * c;
    return d < 1 ? `${Math.round(d * 1000)} m` : `${d.toFixed(1)} km`;
  };

  // Map for selected medicine
  useEffect(() => {
    if (!selectedMed || !mapRef.current) return;
    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
    }
    const phLat = selectedMed.pharmacy_latitude;
    const phLng = selectedMed.pharmacy_longitude;
    if (!phLat || !phLng) return;

    const map = L.map(mapRef.current).setView([phLat, phLng], 14);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a>',
      maxZoom: 19,
    }).addTo(map);

    L.marker([phLat, phLng]).addTo(map).bindPopup(`<b>${selectedMed.pharmacy_name}</b><br/>${selectedMed.pharmacy_address}`).openPopup();

    if (userLocation) {
      const userIcon = L.divIcon({
        className: "",
        html: `<div style="width:14px;height:14px;background:hsl(217,91%,60%);border:2px solid white;border-radius:50%;box-shadow:0 0 8px rgba(59,130,246,0.6);"></div>`,
        iconSize: [14, 14],
        iconAnchor: [7, 7],
      });
      L.marker(userLocation, { icon: userIcon }).addTo(map).bindPopup("Sizning joylashuvingiz");
      L.polyline([userLocation, [phLat, phLng]], { color: "hsl(168, 70%, 38%)", weight: 3, dashArray: "8, 8" }).addTo(map);
      map.fitBounds([userLocation, [phLat, phLng]], { padding: [50, 50] });
    }

    mapInstanceRef.current = map;
    setTimeout(() => map.invalidateSize(), 300);

    return () => { map.remove(); mapInstanceRef.current = null; };
  }, [selectedMed, userLocation]);

  const closeModal = () => {
    setModalOpen(false);
    setSelectedMed(null);
    setResults([]);
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Navbar */}
      <nav className="sticky top-0 z-50 bg-card/80 backdrop-blur-lg border-b border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between h-16">
          <div className="flex items-center gap-2">
            <img src={logoImage} alt="Qulay Apteka" className="w-10 h-10 object-contain" />
            <span className="text-xl font-bold tracking-tight">Qulay Apteka</span>
          </div>
          <div className="flex items-center gap-3">
            <a href="#features" className="text-sm text-muted-foreground hover:text-foreground transition-colors hidden sm:inline">Imkoniyatlar</a>
            <a href="#news" className="text-sm text-muted-foreground hover:text-foreground transition-colors hidden sm:inline">Yangiliklar</a>
            <a href="#contact" className="text-sm text-muted-foreground hover:text-foreground transition-colors hidden sm:inline">Aloqa</a>
            <Button size="sm" onClick={() => navigate("/auth")}>Kirish</Button>
          </div>
        </div>
      </nav>

      {/* Hero Section - no image, gradient background */}
      <section className="relative bg-gradient-to-br from-primary/10 via-background to-accent/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 pb-14">
          <div className="text-center mb-8">
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight mb-3">
              Dori izlash — <span className="text-primary">oson va tez</span>
            </h1>
            <p className="text-muted-foreground text-base sm:text-lg max-w-2xl mx-auto">
              O'zbekiston bo'ylab dorixonalardagi dorilarni qidiring, narxlarni solishtiring va eng yaqin dorixonani toping
            </p>
          </div>

          {/* Search Card */}
          <Card className="max-w-3xl mx-auto shadow-lg border-border/50">
            <CardContent className="p-4 sm:p-6">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-3">
                <Select value={regionName} onValueChange={(v) => { setRegionName(v); setDistrictName(""); }}>
                  <SelectTrigger><SelectValue placeholder="Viloyat tanlang" /></SelectTrigger>
                  <SelectContent>
                    {REGION_NAMES.map((name) => (
                      <SelectItem key={name} value={name}>{name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={districtName} onValueChange={setDistrictName} disabled={!regionName}>
                  <SelectTrigger><SelectValue placeholder="Tuman tanlang" /></SelectTrigger>
                  <SelectContent>
                    {filteredDistricts.map((name) => (
                      <SelectItem key={name} value={name}>{name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    placeholder="Dori nomini yozing..."
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                    className="pl-9"
                  />
                </div>
              </div>
              <Button onClick={handleSearch} disabled={loading || query.length < 2} className="w-full">
                {loading ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Search className="w-4 h-4 mr-2" />}
                Qidirish
              </Button>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* Search Results Modal */}
      <Dialog open={modalOpen} onOpenChange={(open) => { if (!open) closeModal(); }}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto p-0">
          {!selectedMed ? (
            <>
              <DialogHeader className="p-5 pb-0">
                <DialogTitle className="flex items-center gap-2">
                  <Search className="w-5 h-5 text-primary" />
                  Qidiruv natijalari
                </DialogTitle>
                <p className="text-sm text-muted-foreground mt-1">
                  «{query}» bo'yicha {loading ? "qidirilmoqda..." : `${results.length} ta natija topildi`}
                </p>
              </DialogHeader>
              <div className="p-5 pt-3">
                {loading ? (
                  <div className="flex items-center justify-center py-16">
                    <Loader2 className="w-8 h-8 animate-spin text-primary" />
                  </div>
                ) : results.length === 0 ? (
                  <div className="text-center py-16 text-muted-foreground">
                    <Pill className="w-10 h-10 mx-auto mb-3 opacity-30" />
                    <p className="font-medium">Dori topilmadi</p>
                    <p className="text-sm mt-1">Boshqa nom yoki hududni tanlang</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {results.map((med) => {
                      const dist = getDistance(med.pharmacy_latitude, med.pharmacy_longitude);
                      return (
                        <div
                          key={med.id + med.pharmacy_name}
                          className="flex items-center justify-between gap-3 p-3 rounded-lg border border-border hover:border-primary/40 hover:bg-accent/30 cursor-pointer transition-all"
                          onClick={() => setSelectedMed(med)}
                        >
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h3 className="font-semibold text-sm truncate">{med.name}</h3>
                              {med.requires_prescription && (
                                <Badge variant="outline" className="text-[10px] shrink-0">Retsept</Badge>
                              )}
                            </div>
                            <p className="text-base font-bold text-primary mt-0.5">{formatPrice(med.price)}</p>
                            <div className="flex items-center gap-1.5 text-xs text-muted-foreground mt-1">
                              <MapPin className="w-3 h-3 shrink-0" />
                              <span className="truncate">{med.pharmacy_name}</span>
                            </div>
                            {(med.pharmacy_region || med.pharmacy_district) && (
                              <p className="text-[11px] text-muted-foreground/70 mt-0.5 truncate">
                                {[med.pharmacy_region, med.pharmacy_district].filter(Boolean).join(", ")}
                              </p>
                            )}
                          </div>
                          <div className="flex flex-col items-end gap-1.5 shrink-0">
                            {dist && (
                              <Badge variant="secondary" className="text-[10px]">
                                <Navigation className="w-2.5 h-2.5 mr-1" />
                                {dist}
                              </Badge>
                            )}
                            <ChevronRight className="w-4 h-4 text-muted-foreground" />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          ) : (
            /* Selected medicine detail view */
            <div className="p-5">
              <Button variant="ghost" size="sm" className="mb-3 -ml-1" onClick={() => setSelectedMed(null)}>
                <ArrowLeft className="w-4 h-4 mr-1" /> Orqaga
              </Button>

              <h2 className="text-xl font-bold">{selectedMed.name}</h2>
              {selectedMed.generic_name && (
                <p className="text-sm text-muted-foreground">{selectedMed.generic_name}</p>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-4">
                <div className="bg-muted/50 rounded-lg p-3">
                  <div className="flex items-center gap-1 text-xs text-muted-foreground mb-0.5"><Tag className="w-3 h-3" /> Narxi</div>
                  <p className="font-bold text-primary">{formatPrice(selectedMed.price)}</p>
                </div>
                <div className="bg-muted/50 rounded-lg p-3">
                  <div className="flex items-center gap-1 text-xs text-muted-foreground mb-0.5"><Package className="w-3 h-3" /> Mavjud</div>
                  <p className="font-semibold">{selectedMed.stock_quantity} {selectedMed.unit}</p>
                </div>
                <div className="bg-muted/50 rounded-lg p-3">
                  <div className="flex items-center gap-1 text-xs text-muted-foreground mb-0.5"><Pill className="w-3 h-3" /> Kategoriya</div>
                  <p className="font-semibold text-sm">{selectedMed.category || "—"}</p>
                </div>
                {selectedMed.manufacturer && (
                  <div className="bg-muted/50 rounded-lg p-3">
                    <div className="flex items-center gap-1 text-xs text-muted-foreground mb-0.5"><Factory className="w-3 h-3" /> Ishlab chiqaruvchi</div>
                    <p className="font-semibold text-sm">{selectedMed.manufacturer}</p>
                  </div>
                )}
                {selectedMed.expire_date && (
                  <div className="bg-muted/50 rounded-lg p-3">
                    <div className="flex items-center gap-1 text-xs text-muted-foreground mb-0.5"><Calendar className="w-3 h-3" /> Yaroqlilik</div>
                    <p className="font-semibold text-sm">{selectedMed.expire_date}</p>
                  </div>
                )}
                {selectedMed.storage_temperature && (
                  <div className="bg-muted/50 rounded-lg p-3">
                    <div className="flex items-center gap-1 text-xs text-muted-foreground mb-0.5"><Thermometer className="w-3 h-3" /> Harorat</div>
                    <p className="font-semibold text-sm">{selectedMed.storage_temperature}</p>
                  </div>
                )}
              </div>

              {selectedMed.description && (
                <div className="mt-4 p-3 bg-muted/30 rounded-lg">
                  <p className="text-xs text-muted-foreground mb-1 font-medium">Tavsif</p>
                  <p className="text-sm leading-relaxed">{selectedMed.description}</p>
                </div>
              )}

              {/* Pharmacy & map */}
              <div className="mt-5">
                <div className="flex items-center gap-2 mb-2">
                  <MapPin className="w-4 h-4 text-primary" />
                  <span className="font-semibold text-sm">Dorixona ma'lumotlari</span>
                </div>
                <div className="bg-muted/40 rounded-lg p-3 mb-3 space-y-1.5">
                  <p className="font-semibold text-sm">{selectedMed.pharmacy_name}</p>
                  {(selectedMed.pharmacy_region || selectedMed.pharmacy_district) && (
                    <p className="text-xs text-muted-foreground">
                      {[selectedMed.pharmacy_region, selectedMed.pharmacy_district].filter(Boolean).join(", ")}
                    </p>
                  )}
                  {selectedMed.pharmacy_address && (
                    <p className="text-xs text-muted-foreground">{selectedMed.pharmacy_address}</p>
                  )}
                  {selectedMed.pharmacy_phone && (
                    <a
                      href={`tel:${selectedMed.pharmacy_phone}`}
                      className="flex items-center gap-1.5 text-xs text-primary hover:underline"
                    >
                      <Phone className="w-3 h-3" />
                      {selectedMed.pharmacy_phone}
                    </a>
                  )}
                </div>

                {selectedMed.pharmacy_latitude && selectedMed.pharmacy_longitude ? (
                  <div ref={mapRef} className="w-full rounded-lg overflow-hidden border border-border" style={{ height: 280 }} />
                ) : (
                  <div className="w-full h-40 bg-muted rounded-lg flex items-center justify-center text-muted-foreground text-sm">
                    Xaritada joylashuv ma'lumoti mavjud emas
                  </div>
                )}

                {selectedMed.pharmacy_latitude && selectedMed.pharmacy_longitude && (
                  <Button
                    variant="outline"
                    className="w-full mt-3"
                    onClick={() => {
                      const url = userLocation
                        ? `https://www.google.com/maps/dir/${userLocation[0]},${userLocation[1]}/${selectedMed.pharmacy_latitude},${selectedMed.pharmacy_longitude}`
                        : `https://www.google.com/maps?q=${selectedMed.pharmacy_latitude},${selectedMed.pharmacy_longitude}`;
                      window.open(url, "_blank");
                    }}
                  >
                    <Navigation className="w-4 h-4 mr-2" />
                    Google Maps orqali yo'nalish
                  </Button>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Stats */}
      <section className="bg-card border-y border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6 text-center">
            {[
              { value: pharmacyCount.toString(), label: "Dorixonalar", icon: Building2 },
              { value: medicineCount.toString(), label: "Dorilar bazasi", icon: Pill },
              { value: "14", label: "Viloyat qamrovi", icon: MapPin },
              { value: "24/7", label: "Onlayn qidiruv", icon: Clock },
            ].map((s) => (
              <div key={s.label}>
                <s.icon className="w-6 h-6 mx-auto mb-2 text-primary" />
                <p className="text-2xl font-bold">{s.value}</p>
                <p className="text-sm text-muted-foreground">{s.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CRM Features - Why Qulay Apteka */}
      <section id="features" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="text-center mb-12">
          <Badge variant="secondary" className="mb-3">Dorixonalar uchun CRM</Badge>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
            Nima uchun <span className="text-primary">Qulay Apteka</span>ni tanlash kerak?
          </h2>
          <p className="text-muted-foreground mt-3 max-w-2xl mx-auto">
            Dorixonangizni zamonaviy boshqarish tizimi bilan jihozlang. Barcha jarayonlarni bir joydan nazorat qiling — sotuv, ombor, xodimlar va hisobotlar.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {CRM_FEATURES.map((f) => (
            <Card key={f.title} className="hover:shadow-md transition-shadow group border-border/60">
              <CardContent className="p-5">
                <div className="w-11 h-11 rounded-xl bg-primary/10 flex items-center justify-center mb-4 group-hover:bg-primary/20 transition-colors">
                  <f.icon className="w-5 h-5 text-primary" />
                </div>
                <h3 className="font-semibold mb-2">{f.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{f.desc}</p>
              </CardContent>
            </Card>
          ))}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-3xl mx-auto mt-12">
          {/* Starter Plan */}
          <Card className="relative overflow-hidden border-border/60 hover:shadow-lg transition-all group">
            <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-primary/60 to-primary/30" />
            <CardContent className="p-6 pt-8">
              <Badge variant="secondary" className="mb-3">Starter</Badge>
              <div className="mb-4">
                <span className="text-3xl font-bold">499 000</span>
                <span className="text-muted-foreground text-sm ml-1">so'm/oy</span>
              </div>
              <p className="text-sm text-muted-foreground mb-5">Kichik dorixonalar uchun asosiy boshqaruv tizimi</p>
              <ul className="space-y-2.5 mb-6">
                {["QR code orqali dori qo'shish", "Oylik va yillik hisobot", "3 ta admin", "Omborxona nazorati"].map((f) => (
                  <li key={f} className="flex items-start gap-2 text-sm">
                    <ShieldCheck className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
              <Button variant="outline" className="w-full" onClick={() => navigate("/auth")}>
                Boshlash <ChevronRight className="w-4 h-4 ml-1" />
              </Button>
            </CardContent>
          </Card>

          {/* Pro Plan */}
          <Card className="relative overflow-hidden border-primary/40 shadow-md hover:shadow-xl transition-all group ring-1 ring-primary/20">
            <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-primary to-primary/70" />
            <div className="absolute top-4 right-4">
              <Badge className="bg-primary text-primary-foreground">Mashhur</Badge>
            </div>
            <CardContent className="p-6 pt-8">
              <Badge variant="secondary" className="mb-3">Pro</Badge>
              <div className="mb-4">
                <span className="text-3xl font-bold">799 000</span>
                <span className="text-muted-foreground text-sm ml-1">so'm/oy</span>
              </div>
              <p className="text-sm text-muted-foreground mb-5">Ko'p filiali bor dorixonalar uchun kengaytirilgan tizim</p>
              <ul className="space-y-2.5 mb-6">
                {["QR code orqali dori qo'shish", "Oylik va yillik hisobot", "3 ta filial", "10 ta xodim", "Omborxona nazorati", "Qarz daftar"].map((f) => (
                  <li key={f} className="flex items-start gap-2 text-sm">
                    <ShieldCheck className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
              <Button className="w-full" onClick={() => navigate("/auth")}>
                Boshlash <ChevronRight className="w-4 h-4 ml-1" />
              </Button>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* News Section */}
      <section id="news" className="bg-card border-y border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
          <div className="text-center mb-10">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">Yangiliklar va e'lonlar</h2>
            <p className="text-muted-foreground mt-2">Farmatsevtika sohasidagi so'nggi yangiliklar</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {NEWS_ITEMS.map((item, i) => (
              <Card key={i} className="hover:shadow-md transition-shadow cursor-pointer group">
                <CardContent className="p-5">
                  <div className="flex items-center gap-2 mb-3">
                    <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
                      <item.icon className="w-4 h-4 text-primary" />
                    </div>
                    <Badge variant="secondary" className="text-xs">{item.tag}</Badge>
                  </div>
                  <h3 className="font-medium text-sm leading-snug mb-3 group-hover:text-primary transition-colors">{item.title}</h3>
                  <p className="text-xs text-muted-foreground">{item.date}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Contact */}
      <section id="contact" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="text-center mb-10">
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">Biz bilan bog'laning</h2>
          <p className="text-muted-foreground mt-2">Savollar yoki takliflar bo'lsa — yozing!</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-4xl mx-auto">
          <div className="grid grid-cols-1 gap-4">
            {[
              { icon: Phone, label: "+998 99 964 96 95", sub: "Telefon" },
              { icon: Mail, label: "groupwebtexno@gmail.com", sub: "Email" },
              { icon: MapPin, label: "Xorazm viloyati, Shovot tumani", sub: "Manzil" },
            ].map((c) => (
              <Card key={c.sub} className="border border-border/50">
                <CardContent className="p-4">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                      <c.icon className="w-5 h-5 text-primary" />
                    </div>
                    <div>
                      <p className="font-medium text-sm">{c.label}</p>
                      <p className="text-xs text-muted-foreground">{c.sub}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
          <div className="rounded-lg overflow-hidden border border-border shadow-sm">
            <iframe
              src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d337.2119397449118!2d60.2916769000433!3d41.654649020846826!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x41de49003887a0a7%3A0xc84af4a76a6708f4!2sIT%20Park%20Shovot!5e1!3m2!1suz!2s!4v1770960580890!5m2!1suz!2s"
              width="100%"
              height="300"
              style={{ border: 0 }}
              allowFullScreen={true}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
            />
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-[hsl(210,30%,10%)] text-white border-t border-[hsl(210,25%,18%)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-10 mb-10">
            <div>
              <div className="flex items-center gap-2.5 mb-5">
                <img src={logoImage} alt="Qulay Apteka" className="w-9 h-9 object-contain" />
                <span className="text-xl font-bold text-white">Qulay Apteka</span>
              </div>
              <p className="text-sm text-[hsl(210,15%,70%)] leading-relaxed">
                O'zbekiston bo'ylab dorilarni qidirish va dorixonalarni boshqarish uchun yagona platforma
              </p>
              <div className="flex items-center gap-4 mt-5">
                <a href="tel:+998999649695" className="w-10 h-10 rounded-full bg-[hsl(210,25%,18%)] hover:bg-primary flex items-center justify-center transition-colors group">
                  <Phone className="w-4 h-4 text-[hsl(210,15%,70%)] group-hover:text-white transition-colors" />
                </a>
                <a href="mailto:groupwebtexno@gmail.com" className="w-10 h-10 rounded-full bg-[hsl(210,25%,18%)] hover:bg-primary flex items-center justify-center transition-colors group">
                  <Mail className="w-4 h-4 text-[hsl(210,15%,70%)] group-hover:text-white transition-colors" />
                </a>
                <a href="#contact" className="w-10 h-10 rounded-full bg-[hsl(210,25%,18%)] hover:bg-primary flex items-center justify-center transition-colors group">
                  <MapPin className="w-4 h-4 text-[hsl(210,15%,70%)] group-hover:text-white transition-colors" />
                </a>
              </div>
            </div>
            <div>
              <h4 className="font-bold mb-5 text-sm uppercase tracking-wider text-white">Havolalar</h4>
              <ul className="space-y-3">
                <li><a href="#" className="text-sm text-[hsl(210,15%,70%)] hover:text-primary hover:translate-x-1 inline-flex items-center gap-2 transition-all"><ChevronRight className="w-3 h-3" /> Bosh sahifa</a></li>
                <li><a href="#features" className="text-sm text-[hsl(210,15%,70%)] hover:text-primary hover:translate-x-1 inline-flex items-center gap-2 transition-all"><ChevronRight className="w-3 h-3" /> Imkoniyatlar</a></li>
                <li><a href="#news" className="text-sm text-[hsl(210,15%,70%)] hover:text-primary hover:translate-x-1 inline-flex items-center gap-2 transition-all"><ChevronRight className="w-3 h-3" /> Yangiliklar</a></li>
                <li><a href="#contact" className="text-sm text-[hsl(210,15%,70%)] hover:text-primary hover:translate-x-1 inline-flex items-center gap-2 transition-all"><ChevronRight className="w-3 h-3" /> Aloqa</a></li>
              </ul>
            </div>
            <div>
              <h4 className="font-bold mb-5 text-sm uppercase tracking-wider text-white">Bog'lanish</h4>
              <ul className="space-y-4">
                <li className="flex items-center gap-3">
                  <Phone className="w-4 h-4 text-primary shrink-0" />
                  <a href="tel:+998999649695" className="text-sm text-[hsl(210,15%,70%)] hover:text-white transition-colors">+998 99 964 96 95</a>
                </li>
                <li className="flex items-center gap-3">
                  <Mail className="w-4 h-4 text-primary shrink-0" />
                  <a href="mailto:groupwebtexno@gmail.com" className="text-sm text-[hsl(210,15%,70%)] hover:text-white transition-colors">groupwebtexno@gmail.com</a>
                </li>
                <li className="flex items-start gap-3">
                  <MapPin className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                  <span className="text-sm text-[hsl(210,15%,70%)]">Xorazm viloyati, Shovot tumani, IT Park</span>
                </li>
              </ul>
            </div>
          </div>
          <div className="border-t border-[hsl(210,25%,18%)] pt-7 flex flex-col sm:flex-row items-center justify-between gap-3">
            <p className="text-sm text-[hsl(210,15%,60%)]">© 2026 <span className="text-white font-medium">Qulay Apteka</span>. Barcha huquqlar himoyalangan.</p>
            <div className="flex items-center gap-4">
              <a href="#" className="text-xs text-[hsl(210,15%,55%)] hover:text-primary transition-colors">Maxfiylik siyosati</a>
              <span className="text-[hsl(210,25%,25%)]">|</span>
              <a href="#" className="text-xs text-[hsl(210,15%,55%)] hover:text-primary transition-colors">Foydalanish shartlari</a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default LandingPage;

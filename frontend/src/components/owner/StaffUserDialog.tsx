import { useState, useEffect } from "react";
import { api } from "@/lib/api";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Search, Loader2 } from "lucide-react";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
  user?: any; // editing mode
}

const ROLES = [
  { value: "admin", label: "Dorixona egasi" },
  { value: "pharmacist", label: "Dorixona xodimi" },
  { value: "factory_owner", label: "Zavod/Distributor (egasi yoki xodim)" },
  { value: "owner", label: "Owner (Tizim egasi)" },
];

const StaffUserDialog = ({ open, onOpenChange, onSuccess, user }: Props) => {
  const isEdit = !!user;

  const [inn, setInn] = useState("");
  const [pharmacy, setPharmacy] = useState<{ id: string; name: string } | null>(null);
  const [branchId, setBranchId] = useState("");
  const [branches, setBranches] = useState<any[]>([]);
  const [factory, setFactory] = useState<{ id: string; name: string; type: string } | null>(null);
  const [searching, setSearching] = useState(false);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const { toast } = useToast();

  const fetchBranches = async (pharmacyId: string) => {
    try {
      const data = await api.get<any[]>(`/branches?pharmacy_id=${pharmacyId}&limit=500`);
      setBranches(data ?? []);
    } catch {
      setBranches([]);
    }
  };

  // Pre-fill when editing
  useEffect(() => {
    if (open && user) {
      setFullName(user.full_name || "");
      setPhone(user.phone || "");
      setRole(user.role || "");
      setEmail(user.email || "");
      setPassword("");
      setInn("");
      // Pre-load org name for display
      if (user.pharmacy_id) {
        setPharmacy({ id: user.pharmacy_id, name: "" });
        setBranchId(user.branch_id || "");
        fetchBranches(user.pharmacy_id);
        api.get<any[]>("/pharmacies?limit=500").then((data) => {
          const p = (data ?? []).find((x: any) => x.id === user.pharmacy_id);
          if (p) setPharmacy({ id: p.id, name: p.name });
        }).catch(() => {});
      } else if (user.factory_id) {
        setPharmacy(null);
        setBranchId("");
        setBranches([]);
        setFactory({ id: user.factory_id, name: "", type: "" });
        api.get<any[]>("/factories?limit=500").then((data) => {
          const f = (data ?? []).find((x: any) => x.id === user.factory_id);
          if (f) setFactory({ id: f.id, name: f.name, type: f.type });
        }).catch(() => {});
      } else {
        setPharmacy(null);
        setBranchId("");
        setBranches([]);
        setFactory(null);
      }
    } else if (open && !user) {
      resetForm();
    }
  }, [open, user]);

  const searchByInn = async () => {
    if (!inn.trim()) return;
    setSearching(true);
    setPharmacy(null);
    setBranchId("");
    setBranches([]);
    setFactory(null);
    try {
      const pharmacies = await api.get<any[]>("/pharmacies?limit=500");
      const pharmaData = (pharmacies ?? []).find((p: any) => p.inn === inn.trim());
      if (pharmaData) {
        setPharmacy({ id: pharmaData.id, name: pharmaData.name });
        await fetchBranches(pharmaData.id);
        setSearching(false);
        return;
      }
      const factories = await api.get<any[]>("/factories?limit=500");
      const factoryData = (factories ?? []).find((f: any) => f.inn === inn.trim());
      if (factoryData) {
        setFactory({ id: factoryData.id, name: factoryData.name, type: factoryData.type });
      } else {
        toast({ title: "Topilmadi", description: "Bu INN bo'yicha dorixona yoki zavod topilmadi", variant: "destructive" });
      }
    } catch (e: any) {
      toast({ title: "Xatolik", description: e.message, variant: "destructive" });
    }
    setSearching(false);
  };

  const handleSave = async () => {
    if (!fullName || !role) {
      toast({ title: "Ism va lavozimni kiriting", variant: "destructive" });
      return;
    }

    setSaving(true);
    try {
      if (isEdit) {
        // Update user info
        await api.patch(`/users/${user.id}`, {
          full_name: fullName,
          phone: phone || null,
          pharmacy_id: pharmacy?.id ?? null,
          branch_id: pharmacy?.id ? (branchId || null) : null,
          factory_id: factory?.id ?? null,
        });
        // Update role if changed
        if (role !== user.role) {
          await api.patch(`/users/${user.id}/role`, { role });
        }
        // Update password if provided
        if (password && password.length >= 6) {
          await api.patch(`/users/${user.id}`, { password });
        }
        toast({ title: "Foydalanuvchi yangilandi" });
      } else {
        if (!email || !password) {
          toast({ title: "Email va parolni kiriting", variant: "destructive" });
          setSaving(false);
          return;
        }
        if (password.length < 6) {
          toast({ title: "Parol kamida 6 ta belgidan iborat bo'lishi kerak", variant: "destructive" });
          setSaving(false);
          return;
        }
        await api.post("/auth/register", {
          email,
          password,
          full_name: fullName,
          phone: phone || null,
          role,
          pharmacy_id: pharmacy?.id ?? null,
          branch_id: pharmacy?.id ? (branchId || null) : null,
          factory_id: factory?.id ?? null,
        });
        toast({ title: "Xodim muvaffaqiyatli qo'shildi" });
      }
      resetForm();
      onOpenChange(false);
      onSuccess();
    } catch (e: any) {
      toast({ title: "Xatolik", description: e.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const resetForm = () => {
    setInn("");
    setPharmacy(null);
    setBranchId("");
    setBranches([]);
    setFactory(null);
    setFullName("");
    setPhone("");
    setRole("");
    setEmail("");
    setPassword("");
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) resetForm(); onOpenChange(v); }}>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Foydalanuvchini tahrirlash" : "Yangi xodim qo'shish"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">

          {/* INN search */}
          <div className="space-y-2">
            <Label>Dorixona / Zavod INN raqami</Label>
            <div className="flex gap-2">
              <Input
                placeholder="INN kiriting..."
                value={inn}
                onChange={(e) => setInn(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && searchByInn()}
              />
              <Button variant="outline" size="icon" onClick={searchByInn} disabled={searching}>
                {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              </Button>
            </div>
            {pharmacy && pharmacy.name && (
              <p className="text-sm text-primary font-medium">✓ Dorixona: {pharmacy.name}</p>
            )}
            {factory && factory.name && (
              <p className="text-sm text-primary font-medium">✓ {factory.type === "factory" ? "Zavod" : "Distributor"}: {factory.name}</p>
            )}
          </div>

          {pharmacy && (
            <div className="space-y-2">
              <Label>Filial (ixtiyoriy)</Label>
              <Select value={branchId || "__none__"} onValueChange={(v) => setBranchId(v === "__none__" ? "" : v)}>
                <SelectTrigger><SelectValue placeholder="Filialni tanlang" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">Bosh filial / Belgilanmagan</SelectItem>
                  {branches.map((b) => (
                    <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="space-y-2">
            <Label>Ism familiya *</Label>
            <Input placeholder="To'liq ism" value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </div>

          <div className="space-y-2">
            <Label>Telefon</Label>
            <Input placeholder="+998..." value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>

          <div className="space-y-2">
            <Label>Lavozim *</Label>
            <Select
              value={role}
              onValueChange={(v) => {
                setRole(v);
                if (v === "factory_owner") {
                  setPharmacy(null);
                  setBranchId("");
                  setBranches([]);
                }
              }}
            >
              <SelectTrigger><SelectValue placeholder="Lavozimni tanlang" /></SelectTrigger>
              <SelectContent>
                {ROLES.map((r) => (
                  <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Login credentials */}
          <div className="border-t border-border pt-4 space-y-3">
            <p className="text-sm font-medium text-muted-foreground">
              {isEdit ? "Kirish ma'lumotlari (o'zgartirish uchun to'ldiring)" : "Kirish ma'lumotlari"}
            </p>
            {!isEdit && (
              <div className="space-y-2">
                <Label>Email (Login) *</Label>
                <Input
                  type="email"
                  placeholder="email@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            )}
            {isEdit && (
              <div className="space-y-1">
                <Label className="text-muted-foreground text-xs">Login</Label>
                <p className="text-sm font-medium px-3 py-2 bg-muted rounded-md">{user.email}</p>
              </div>
            )}
            <div className="space-y-2">
              <Label>{isEdit ? "Yangi parol (ixtiyoriy)" : "Parol *"}</Label>
              <Input
                type="password"
                placeholder={isEdit ? "O'zgartirish uchun kiriting" : "Kamida 6 belgi"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => { resetForm(); onOpenChange(false); }}>
            Bekor qilish
          </Button>
          <Button onClick={handleSave} disabled={saving}>
            {saving && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
            {isEdit ? "Saqlash" : "Qo'shish"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default StaffUserDialog;

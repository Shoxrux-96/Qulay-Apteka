import { useEffect, useState, useMemo } from "react";
import { api } from "@/lib/api";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Trash2, Download, Search, UserPlus, KeyRound, Loader2, Eye, EyeOff, Pencil } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import StaffUserDialog from "@/components/owner/StaffUserDialog";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";

const PAGE_SIZES = [50, 100, 200];

const ROLE_LABELS: Record<string, string> = {
  admin: "Dorixona egasi",
  owner: "Owner",
  pharmacist: "Dorixona xodimi",
  factory_owner: "Zavod/Distributor",
  customer: "Mijoz",
  distributor: "Distributor",
};

const ROLE_VARIANTS: Record<string, "default" | "secondary" | "outline"> = {
  admin: "default",
  owner: "default",
  pharmacist: "secondary",
  factory_owner: "secondary",
  distributor: "secondary",
  customer: "outline",
};

const OwnerUsers = () => {
  const [users, setUsers] = useState<any[]>([]);
  const [pharmacyMap, setPharmacyMap] = useState<Record<string, string>>({});
  const [branchMap, setBranchMap] = useState<Record<string, string>>({});
  const [factoryMap, setFactoryMap] = useState<Record<string, string>>({});
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [loading, setLoading] = useState(false);
  
  const [staffDialogOpen, setStaffDialogOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<any>(null);
  const [passwordDialog, setPasswordDialog] = useState<{ open: boolean; userId: string; name: string }>({ open: false, userId: "", name: "" });
  const [newPassword, setNewPassword] = useState("");
  const [changingPw, setChangingPw] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const { toast } = useToast();

  // Asosiy foydalanuvchilarni yuklash (Limit kamaytirildi)
  const fetchUsers = async () => {
    setLoading(true);
    try {
      // 100000 limit o'rniga 1000 ishlatildi (server ko'tara olishi uchun)
      const data = await api.get<any[]>("/users?limit=1000");
      setUsers(data ?? []);
    } catch (e: any) {
      toast({ title: "Xatolik", description: "Foydalanuvchilarni yuklab bo'lmadi", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  // Tashkiliy ma'lumotlarni parallel yuklash
  const fetchMetadata = async () => {
    try {
      const [pharms, branches, factories] = await Promise.allSettled([
        api.get<any[]>("/pharmacies?limit=500"),
        api.get<any[]>("/branches?limit=500"), // 1000 dan 500 ga tushirildi
        api.get<any[]>("/factories?limit=500")
      ]);

      if (pharms.status === 'fulfilled') {
        const map: Record<string, string> = {};
        pharms.value?.forEach((p) => { map[p.id] = p.name; });
        setPharmacyMap(map);
      }
      
      if (branches.status === 'fulfilled') {
        const map: Record<string, string> = {};
        branches.value?.forEach((b) => { map[b.id] = b.name; });
        setBranchMap(map);
      }

      if (factories.status === 'fulfilled') {
        const map: Record<string, string> = {};
        factories.value?.forEach((f) => { map[f.id] = f.name; });
        setFactoryMap(map);
      }
    } catch (err) {
      console.error("Metadata error", err);
    }
  };

  useEffect(() => {
    fetchUsers();
    fetchMetadata();
  }, []);

  const getOrg = (u: any) => {
    if (u.pharmacy_id && pharmacyMap[u.pharmacy_id]) {
      const pName = pharmacyMap[u.pharmacy_id];
      const bName = u.branch_id ? branchMap[u.branch_id] : null;
      return bName ? `${pName} / ${bName}` : pName;
    }
    if (u.factory_id && factoryMap[u.factory_id]) return factoryMap[u.factory_id];
    return "-";
  };

  const handleDelete = async (userId: string) => {
    if (!confirm("Foydalanuvchini o'chirishni tasdiqlaysizmi?")) return;
    try {
      await api.delete(`/users/${userId}`);
      toast({ title: "Foydalanuvchi o'chirildi" });
      fetchUsers();
    } catch (e: any) {
      toast({ title: "Xatolik", description: e.message, variant: "destructive" });
    }
  };

  const handleChangePassword = async () => {
    if (!newPassword || newPassword.length < 6) {
      toast({ title: "Xato", description: "Parol kamida 6 ta belgidan iborat bo'lishi kerak", variant: "destructive" });
      return;
    }
    setChangingPw(true);
    try {
      await api.patch(`/users/${passwordDialog.userId}`, { password: newPassword });
      toast({ title: "Muvaffaqiyatli", description: "Parol o'zgartirildi" });
      setPasswordDialog({ open: false, userId: "", name: "" });
      setNewPassword("");
    } catch (e: any) {
      toast({ title: "Xatolik", description: e.message, variant: "destructive" });
    } finally {
      setChangingPw(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) =>
      u.full_name?.toLowerCase().includes(q) ||
      u.email?.toLowerCase().includes(q) ||
      u.phone?.includes(q) ||
      (u.pharmacy_id && pharmacyMap[u.pharmacy_id]?.toLowerCase().includes(q)) ||
      (u.branch_id && branchMap[u.branch_id]?.toLowerCase().includes(q)) ||
      (ROLE_LABELS[u.role] || "").toLowerCase().includes(q)
    );
  }, [users, search, pharmacyMap, branchMap]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  const exportExcel = () => {
    if (filtered.length === 0) return;
    const rows = filtered.map((u, i) => ({
      "№": i + 1,
      "Ism": u.full_name || "—",
      "Login (email)": u.email || "—",
      "Telefon": u.phone || "—",
      "Tashkilot": getOrg(u),
      "Rol": ROLE_LABELS[u.role] || u.role || "—",
      "Qo'shilgan": u.created_at ? new Date(u.created_at).toLocaleDateString("uz-UZ") : "—",
    }));
    const header = Object.keys(rows[0]);
    const csv = [
      "\uFEFF" + header.join(";"),
      ...rows.map((r) => header.map((h) => `"${String((r as any)[h] ?? "").replace(/"/g, '""')}"`).join(";")),
    ].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = "foydalanuvchilar.csv"; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4 animate-fade-in">
      <div>
        <h1 className="page-title">Foydalanuvchilar</h1>
        <p className="page-description">Barcha tizim foydalanuvchilari</p>
      </div>

      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Ism, login, telefon..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            className="pl-9"
          />
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" onClick={() => { setEditingUser(null); setStaffDialogOpen(true); }}>
            <UserPlus className="w-4 h-4 mr-2" /> Xodim qo'shish
          </Button>
          <Button variant="outline" size="sm" onClick={exportExcel}>
            <Download className="w-4 h-4 mr-2" /> Excel
          </Button>
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10">№</TableHead>
                <TableHead>Foydalanuvchi</TableHead>
                <TableHead>Login</TableHead>
                <TableHead>Telefon</TableHead>
                <TableHead>Tashkilot</TableHead>
                <TableHead>Rol</TableHead>
                <TableHead>Qo'shilgan</TableHead>
                <TableHead className="w-[100px] text-right">Amallar</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center py-12">
                    <Loader2 className="w-8 h-8 animate-spin mx-auto text-primary" />
                    <p className="mt-2 text-sm text-muted-foreground">Yuklanmoqda...</p>
                  </TableCell>
                </TableRow>
              ) : paginated.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                    Foydalanuvchilar topilmadi
                  </TableCell>
                </TableRow>
              ) : paginated.map((u, i) => (
                <TableRow key={u.id}>
                  <TableCell className="text-muted-foreground text-xs">
                    {(page - 1) * pageSize + i + 1}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <Avatar className="w-8 h-8">
                        <AvatarFallback className="bg-primary/10 text-primary text-xs">
                          {u.full_name?.charAt(0)?.toUpperCase() || "?"}
                        </AvatarFallback>
                      </Avatar>
                      <span className="font-medium text-sm">{u.full_name || "Nomsiz"}</span>
                    </div>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">{u.email || "—"}</TableCell>
                  <TableCell className="text-sm whitespace-nowrap">{u.phone || "—"}</TableCell>
                  <TableCell className="text-sm">{getOrg(u)}</TableCell>
                  <TableCell>
                    <Badge variant={ROLE_VARIANTS[u.role] ?? "outline"} className="font-normal">
                      {ROLE_LABELS[u.role] || u.role || "—"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground text-xs">
                    {u.created_at ? new Date(u.created_at).toLocaleDateString("uz-UZ") : "—"}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        size="icon" variant="ghost" className="h-8 w-8"
                        onClick={() => { setEditingUser(u); setStaffDialogOpen(true); }}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </Button>
                      <Button
                        size="icon" variant="ghost" className="h-8 w-8"
                        onClick={() => setPasswordDialog({ open: true, userId: u.id, name: u.full_name || "Nomsiz" })}
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                      </Button>
                      <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => handleDelete(u.id)}>
                        <Trash2 className="w-3.5 h-3.5 text-destructive" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between px-4 py-3 border-t border-border bg-muted/20">
          <div className="flex items-center gap-4 text-xs text-muted-foreground">
            <span>Jami: {filtered.length} ta</span>
            <div className="flex items-center gap-2">
              <span>Ko'rsatish:</span>
              <Select value={String(pageSize)} onValueChange={(v) => { setPageSize(Number(v)); setPage(1); }}>
                <SelectTrigger className="w-[75px] h-7 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {PAGE_SIZES.map((s) => <SelectItem key={s} value={String(s)}>{s}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" className="h-8" disabled={page <= 1} onClick={() => setPage(page - 1)}>
              Oldingi
            </Button>
            <span className="text-xs font-medium">{page} / {totalPages}</span>
            <Button variant="outline" size="sm" className="h-8" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>
              Keyingi
            </Button>
          </div>
        </div>
      </div>

      <StaffUserDialog
        open={staffDialogOpen}
        onOpenChange={(v) => { setStaffDialogOpen(v); if (!v) setEditingUser(null); }}
        onSuccess={fetchUsers}
        user={editingUser}
      />

      <Dialog open={passwordDialog.open} onOpenChange={(v) => {
        if (!v) { setPasswordDialog({ open: false, userId: "", name: "" }); setNewPassword(""); setShowPassword(false); }
      }}>
        <DialogContent className="sm:max-w-[400px]">
          <DialogHeader>
            <DialogTitle className="text-lg">Parolni yangilash</DialogTitle>
            <p className="text-sm text-muted-foreground">{passwordDialog.name} uchun yangi parol o'rnating</p>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Yangi parol</Label>
              <div className="relative">
                <Input
                  type={showPassword ? "text" : "password"}
                  placeholder="Kamida 6 ta belgi"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="pr-10"
                />
                <Button 
                   type="button" variant="ghost" size="icon" 
                   className="absolute right-0 top-0 h-full hover:bg-transparent" 
                   onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </Button>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPasswordDialog({ open: false, userId: "", name: "" })}>
              Bekor qilish
            </Button>
            <Button onClick={handleChangePassword} disabled={changingPw}>
              {changingPw && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
              Saqlash
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default OwnerUsers;
import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Pencil, Plus, Search, Trash2 } from "lucide-react";

const ROLE_LABELS: Record<string, string> = {
  admin: "Dorixona egasi",
  pharmacist: "Dorixona xodimi",
  owner: "Owner",
  factory_owner: "Zavod/Distributor",
  customer: "Mijoz",
};

const ROLE_VARIANTS: Record<string, "default" | "secondary" | "outline"> = {
  admin: "default",
  pharmacist: "secondary",
  owner: "default",
  factory_owner: "secondary",
  customer: "outline",
};

const MANAGEABLE_ROLES = [
  { value: "admin", label: "Dorixona egasi" },
  { value: "pharmacist", label: "Dorixona xodimi" },
];

interface UserFormState {
  full_name: string;
  phone: string;
  email: string;
  password: string;
  role: string;
  branch_id: string;
}

const EMPTY_FORM: UserFormState = {
  full_name: "",
  phone: "",
  email: "",
  password: "",
  role: "pharmacist",
  branch_id: "",
};

const UsersPage = () => {
  const { user, role } = useAuth();
  const { toast } = useToast();
  const canManage = role === "admin";

  const [users, setUsers] = useState<any[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<any>(null);
  const [form, setForm] = useState<UserFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const branchMap = useMemo(() => {
    const map: Record<string, string> = {};
    branches.forEach((b) => { map[b.id] = b.name; });
    return map;
  }, [branches]);

  const fetchUsers = async () => {
    if (!user) return;
    try {
      const params = user.pharmacy_id
        ? `/users?pharmacy_id=${user.pharmacy_id}&limit=500`
        : `/users?limit=500`;
      const data = await api.get<any[]>(params);
      setUsers(data ?? []);
    } catch (e: any) {
      toast({ title: "Xatolik", description: e.message, variant: "destructive" });
    }
  };

  const fetchBranches = async () => {
    if (!canManage || !user?.pharmacy_id) {
      setBranches([]);
      return;
    }
    try {
      const data = await api.get<any[]>(`/branches?pharmacy_id=${user.pharmacy_id}&limit=500`);
      setBranches(data ?? []);
    } catch {
      setBranches([]);
    }
  };

  useEffect(() => {
    fetchUsers();
    fetchBranches();
  }, [user?.id, user?.pharmacy_id, canManage]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) =>
      (u.full_name || "").toLowerCase().includes(q) ||
      (u.email || "").toLowerCase().includes(q) ||
      (u.phone || "").toLowerCase().includes(q) ||
      (ROLE_LABELS[u.role] || u.role || "").toLowerCase().includes(q) ||
      (branchMap[u.branch_id] || "").toLowerCase().includes(q)
    );
  }, [users, search, branchMap]);

  const openCreate = () => {
    setEditingUser(null);
    setForm({
      ...EMPTY_FORM,
      branch_id: user?.branch_id || "",
    });
    setDialogOpen(true);
  };

  const openEdit = (u: any) => {
    setEditingUser(u);
    setForm({
      full_name: u.full_name || "",
      phone: u.phone || "",
      email: u.email || "",
      password: "",
      role: u.role || "pharmacist",
      branch_id: u.branch_id || "",
    });
    setDialogOpen(true);
  };

  const resolveBranchId = (): string | null => {
    if (user?.branch_id) return user.branch_id;
    return form.branch_id || null;
  };

  const handleSave = async () => {
    if (!canManage || !user?.pharmacy_id) return;
    if (!form.full_name.trim()) {
      toast({ title: "Ism-familiya kiriting", variant: "destructive" });
      return;
    }
    if (!form.role) {
      toast({ title: "Rolni tanlang", variant: "destructive" });
      return;
    }
    if (!editingUser && !form.email.trim()) {
      toast({ title: "Email kiriting", variant: "destructive" });
      return;
    }
    if (!editingUser && form.password.length < 6) {
      toast({ title: "Parol kamida 6 ta belgidan iborat bo'lishi kerak", variant: "destructive" });
      return;
    }
    if (editingUser && form.password && form.password.length < 6) {
      toast({ title: "Yangi parol kamida 6 ta belgidan iborat bo'lishi kerak", variant: "destructive" });
      return;
    }

    setSaving(true);
    try {
      if (editingUser) {
        await api.patch(`/users/${editingUser.id}`, {
          full_name: form.full_name.trim(),
          phone: form.phone.trim() || null,
          branch_id: resolveBranchId(),
        });

        if (form.role !== editingUser.role) {
          await api.patch(`/users/${editingUser.id}/role`, { role: form.role });
        }

        if (form.password) {
          await api.patch(`/users/${editingUser.id}`, { password: form.password });
        }

        toast({ title: "Foydalanuvchi yangilandi" });
      } else {
        await api.post("/users", {
          email: form.email.trim(),
          password: form.password,
          full_name: form.full_name.trim(),
          phone: form.phone.trim() || null,
          role: form.role,
          pharmacy_id: user.pharmacy_id,
          branch_id: resolveBranchId(),
        });
        toast({ title: "Xodim qo'shildi" });
      }

      setDialogOpen(false);
      setEditingUser(null);
      setForm(EMPTY_FORM);
      await fetchUsers();
    } catch (e: any) {
      toast({ title: "Xatolik", description: e.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (target: any) => {
    if (!canManage) return;
    if (target.id === user?.id) {
      toast({ title: "O'zingizni o'chira olmaysiz", variant: "destructive" });
      return;
    }
    if (!confirm("Foydalanuvchini o'chirishni tasdiqlaysizmi?")) return;
    try {
      await api.delete(`/users/${target.id}`);
      toast({ title: "Foydalanuvchi o'chirildi" });
      await fetchUsers();
    } catch (e: any) {
      toast({ title: "Xatolik", description: e.message, variant: "destructive" });
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="page-header">
          <h1 className="page-title">Foydalanuvchilar</h1>
          <p className="page-description">Filial va dorixona xodimlarini boshqarish</p>
        </div>
        {canManage && (
          <Button size="sm" onClick={openCreate}>
            <Plus className="w-4 h-4 mr-2" />
            Xodim qo'shish
          </Button>
        )}
      </div>

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input
          placeholder="Ism, email, telefon yoki filial..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9"
        />
      </div>

      <div className="rounded-xl border border-border bg-card overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Foydalanuvchi</TableHead>
              <TableHead>Telefon</TableHead>
              <TableHead>Rol</TableHead>
              <TableHead>Filial</TableHead>
              <TableHead>Qo'shilgan</TableHead>
              {canManage && <TableHead className="w-[90px]">Amallar</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={canManage ? 6 : 5} className="text-center py-8 text-muted-foreground">
                  Foydalanuvchilar topilmadi
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((u) => (
                <TableRow key={u.id}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <Avatar className="w-8 h-8">
                        <AvatarFallback className="bg-primary text-primary-foreground text-xs">
                          {u.full_name?.charAt(0)?.toUpperCase() || "?"}
                        </AvatarFallback>
                      </Avatar>
                      <div>
                        <p className="font-medium">{u.full_name || "Nomsiz"}</p>
                        <p className="text-xs text-muted-foreground">{u.email || "-"}</p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>{u.phone || "-"}</TableCell>
                  <TableCell>
                    <Badge variant={ROLE_VARIANTS[u.role] ?? "outline"}>
                      {ROLE_LABELS[u.role] || u.role || "user"}
                    </Badge>
                  </TableCell>
                  <TableCell>{u.branch_id ? (branchMap[u.branch_id] || "Filial") : "Bosh filial"}</TableCell>
                  <TableCell className="text-muted-foreground text-sm">
                    {u.created_at ? new Date(u.created_at).toLocaleDateString("uz-UZ") : "-"}
                  </TableCell>
                  {canManage && (
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <Button size="icon" variant="ghost" onClick={() => openEdit(u)}>
                          <Pencil className="w-4 h-4 text-muted-foreground" />
                        </Button>
                        <Button size="icon" variant="ghost" onClick={() => handleDelete(u)}>
                          <Trash2 className="w-4 h-4 text-destructive" />
                        </Button>
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <Dialog open={dialogOpen} onOpenChange={(v) => { if (!saving) setDialogOpen(v); }}>
        <DialogContent className="sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle>{editingUser ? "Xodimni tahrirlash" : "Yangi xodim qo'shish"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Ism familiya *</Label>
              <Input
                value={form.full_name}
                onChange={(e) => setForm((f) => ({ ...f, full_name: e.target.value }))}
                placeholder="To'liq ism"
              />
            </div>

            <div className="space-y-2">
              <Label>Telefon</Label>
              <Input
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                placeholder="+998..."
              />
            </div>

            {!editingUser && (
              <div className="space-y-2">
                <Label>Email (login) *</Label>
                <Input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                  placeholder="email@example.com"
                />
              </div>
            )}

            {editingUser && (
              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">Login</Label>
                <p className="text-sm px-3 py-2 rounded-md bg-muted">{editingUser.email}</p>
              </div>
            )}

            <div className="space-y-2">
              <Label>Rol *</Label>
              <Select value={form.role} onValueChange={(v) => setForm((f) => ({ ...f, role: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {MANAGEABLE_ROLES.map((r) => (
                    <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Filial</Label>
              {user?.branch_id ? (
                <p className="text-sm px-3 py-2 rounded-md bg-muted">
                  {branchMap[user.branch_id] || "Joriy filial"}
                </p>
              ) : (
                <Select
                  value={form.branch_id || "__none__"}
                  onValueChange={(v) => setForm((f) => ({ ...f, branch_id: v === "__none__" ? "" : v }))}
                >
                  <SelectTrigger><SelectValue placeholder="Filialni tanlang" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">Bosh filial / Belgilanmagan</SelectItem>
                    {branches.map((b) => (
                      <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>

            <div className="space-y-2">
              <Label>{editingUser ? "Yangi parol (ixtiyoriy)" : "Parol *"}</Label>
              <Input
                type="password"
                value={form.password}
                onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                placeholder={editingUser ? "O'zgartirish uchun kiriting" : "Kamida 6 belgi"}
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setDialogOpen(false);
                setEditingUser(null);
                setForm(EMPTY_FORM);
              }}
              disabled={saving}
            >
              Bekor
            </Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving ? "Saqlanmoqda..." : (editingUser ? "Saqlash" : "Qo'shish")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default UsersPage;

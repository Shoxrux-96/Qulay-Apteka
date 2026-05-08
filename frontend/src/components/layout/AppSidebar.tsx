import React from "react";
import { NavLink, useLocation } from "react-router-dom";
import {
  LayoutDashboard,
  Pill,
  Warehouse,
  ShoppingCart,
  Users,
  BarChart3,
  LogOut,
  ChevronLeft,
  Menu,
  BookOpen,
  FileText,
  Tag,
  X,
  Store,
  ClipboardList,
  GitBranch,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useState, useEffect } from "react";
import { cn } from "@/lib/utils";
import logoQulay from "@/assets/logo-qulay.png";
import { useIsMobile } from "@/hooks/use-mobile";
import NotificationBell from "@/components/NotificationBell";

type NavItem = { to: string; icon: React.ComponentType<{ className?: string }>; label: string; roles?: string[]; pharmacyOnly?: boolean; branchHidden?: boolean };

// pharmacyOnly = faqat dorixona admini ko'radi (branch_id yo'q)
// branchHidden = filial foydalanuvchisi ko'rmaydi
const navItems: NavItem[] = [
  { to: "/dashboard",       icon: LayoutDashboard, label: "Dashboard" },
  { to: "/pos",             icon: ShoppingCart,    label: "Sotuv kassa",       roles: ["pharmacist", "admin"] },
  { to: "/medicines",       icon: Pill,            label: "Dorilar",            roles: ["pharmacist", "admin"] },
  { to: "/inventory",       icon: Warehouse,       label: "Omborxona",          roles: ["pharmacist", "admin"] },
  { to: "/debts",           icon: BookOpen,        label: "Qarzdaftar",         roles: ["pharmacist", "admin"] },
  { to: "/sales",           icon: FileText,        label: "Sotuvlar hisoboti",  roles: ["pharmacist", "admin"] },
  { to: "/reports",         icon: BarChart3,       label: "Hisobot",            roles: ["pharmacist", "admin"] },
  { to: "/marketplace",     icon: Store,           label: "Marketplace",        branchHidden: true },
  { to: "/orders",          icon: ClipboardList,   label: "Buyurtmalar",        branchHidden: true },
  { to: "/branches",        icon: GitBranch,       label: "Filiallar",          pharmacyOnly: true, roles: ["pharmacist", "admin"] },
  { to: "/branch-reports",  icon: BarChart3,       label: "Filial hisoboti",    pharmacyOnly: true, roles: ["pharmacist", "admin"] },
  { to: "/users",           icon: Users,           label: "Foydalanuvchilar",   pharmacyOnly: true, roles: ["pharmacist", "admin"] },
  { to: "/subscription",    icon: Tag,             label: "Tarif reja",         pharmacyOnly: true, roles: ["pharmacist", "admin"] },
];

const AppSidebar = () => {
  const { signOut, user, role } = useAuth();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const isMobile = useIsMobile();
  const [mobileOpen, setMobileOpen] = useState(false);
  const isBranchUser = !!user?.branch_id;

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  const visibleNavItems = navItems.filter((item) => {
    if (item.roles && !(role && item.roles.includes(role))) return false;
    if (item.pharmacyOnly && isBranchUser) return false;
    if (item.branchHidden && isBranchUser) return false;
    return true;
  });

  const renderNav = (showLabel: boolean) =>
    visibleNavItems.map((item) => {
      const isActive = location.pathname === item.to;
      return (
        <NavLink
          key={item.to}
          to={item.to}
          className={cn(
            "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-150",
            isActive
              ? "bg-sidebar-primary text-sidebar-primary-foreground shadow-sm"
              : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
          )}
        >
          <item.icon className="w-4 h-4 flex-shrink-0" />
          {showLabel && <span>{item.label}</span>}
        </NavLink>
      );
    });

  if (isMobile) {
    return (
      <>
        <div className="fixed top-0 left-0 right-0 h-14 bg-sidebar border-b border-sidebar-border flex items-center px-4 z-40">
          <button onClick={() => setMobileOpen(true)} className="p-2 rounded-md hover:bg-sidebar-accent transition-colors">
            <Menu className="w-5 h-5 text-sidebar-foreground" />
          </button>
          <div className="flex items-center gap-2 ml-3">
            <div className="w-8 h-8 rounded-full bg-white flex items-center justify-center shadow-sm">
              <img src={logoQulay} alt="Qulay Apteka" className="w-7 h-7 object-contain" />
            </div>
            <span className="font-display font-bold text-sm text-sidebar-primary">Qulay Apteka</span>
          </div>
        </div>

        {mobileOpen && <div className="fixed inset-0 bg-black/50 z-50" onClick={() => setMobileOpen(false)} />}

        <aside className={cn(
          "fixed left-0 top-0 h-screen w-[260px] bg-sidebar text-sidebar-foreground border-r border-sidebar-border flex flex-col z-50 transition-transform duration-300",
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        )}>
          <div className="flex items-center justify-between p-4 border-b border-sidebar-border">
            <div className="flex items-center gap-2">
              <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center shadow-sm">
                <img src={logoQulay} alt="Qulay Apteka" className="w-9 h-9 object-contain" />
              </div>
              <span className="font-display font-bold text-base text-sidebar-primary">Qulay Apteka</span>
            </div>
            <button onClick={() => setMobileOpen(false)} className="p-1.5 rounded-md hover:bg-sidebar-accent">
              <X className="w-4 h-4" />
            </button>
          </div>
          <nav className="flex-1 py-4 px-2 space-y-1 overflow-y-auto">{renderNav(true)}</nav>
          <div className="p-3 border-t border-sidebar-border">
            <div className="mb-3 px-2">
              <p className="text-xs truncate text-sidebar-foreground/70">{user?.email}</p>
              <p className="text-xs text-sidebar-primary capitalize">{role ?? "user"}</p>
            </div>
            <div className="flex items-center gap-1">
              <button onClick={signOut} className="flex items-center gap-3 flex-1 px-3 py-2 rounded-lg text-sm text-sidebar-foreground hover:bg-sidebar-accent transition-colors">
                <LogOut className="w-4 h-4" /><span>Chiqish</span>
              </button>
              <NotificationBell />
            </div>
          </div>
        </aside>
      </>
    );
  }

  return (
    <aside className={cn(
      "fixed left-0 top-0 h-screen bg-sidebar text-sidebar-foreground border-r border-sidebar-border flex flex-col transition-all duration-300 z-50",
      collapsed ? "w-[68px]" : "w-[240px]"
    )}>
      <div className="flex items-center justify-between p-4 border-b border-sidebar-border">
        {!collapsed && (
          <div className="flex items-center gap-2">
            <div className="w-12 h-12 rounded-full bg-white flex items-center justify-center flex-shrink-0 shadow-sm">
              <img src={logoQulay} alt="Qulay Apteka" className="w-11 h-11 object-contain" />
            </div>
            <span className="font-display font-bold text-base text-sidebar-primary">Qulay Apteka</span>
          </div>
        )}
        <button onClick={() => setCollapsed(!collapsed)} className="p-1.5 rounded-md hover:bg-sidebar-accent transition-colors">
          {collapsed ? <Menu className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
      </div>
      <nav className="flex-1 py-4 px-2 space-y-1 overflow-y-auto">{renderNav(!collapsed)}</nav>
      <div className="p-3 border-t border-sidebar-border">
        {!collapsed && (
          <div className="mb-3 px-2">
            <p className="text-xs truncate text-sidebar-foreground/70">{user?.email}</p>
            <p className="text-xs text-sidebar-primary capitalize">
              {isBranchUser ? "Filial xodimi" : role ?? "user"}
            </p>
          </div>
        )}
        <div className="flex items-center gap-1">
          <button onClick={signOut} className="flex items-center gap-3 flex-1 px-3 py-2 rounded-lg text-sm text-sidebar-foreground hover:bg-sidebar-accent transition-colors">
            <LogOut className="w-4 h-4" />
            {!collapsed && <span>Chiqish</span>}
          </button>
          <NotificationBell />
        </div>
      </div>
    </aside>
  );
};

export default AppSidebar;

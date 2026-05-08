import { NavLink, useLocation } from "react-router-dom";
import {
  LayoutDashboard,
  Pill,
  Warehouse,
  ClipboardList,
  BarChart3,
  LogOut,
  ChevronLeft,
  Menu,
  X,
  CreditCard,
  Store,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useState, useEffect } from "react";
import { cn } from "@/lib/utils";
import logoQulay from "@/assets/logo-qulay.png";
import { useIsMobile } from "@/hooks/use-mobile";
import NotificationBell from "@/components/NotificationBell";

const navItems = [
  { to: "/factory/dashboard",   icon: LayoutDashboard, label: "Dashboard" },
  { to: "/factory/medicines",   icon: Pill,            label: "Dorilar" },
  { to: "/factory/inventory",   icon: Warehouse,       label: "Omborxona" },
  { to: "/factory/orders",      icon: ClipboardList,   label: "Buyurtmalar" },
  { to: "/factory/marketplace",  icon: Store,       label: "Marketplace" },
  { to: "/factory/subscription", icon: CreditCard,  label: "Obuna" },
  { to: "/factory/reports",      icon: BarChart3,   label: "Hisobotlar" },
];

const FactoryOwnerSidebar = () => {
  const { signOut, user } = useAuth();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const isMobile = useIsMobile();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  const renderNavItems = (showLabel: boolean) =>
    navItems.map((item) => {
      const isActive = location.pathname === item.to;
      return (
        <NavLink
          key={item.to}
          to={item.to}
          className={cn(
            "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-150",
            isActive
              ? "bg-primary text-primary-foreground shadow-sm"
              : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
          )}
        >
          <item.icon className="w-4 h-4 flex-shrink-0" />
          {showLabel && <span>{item.label}</span>}
        </NavLink>
      );
    });

  const logoBlock = (
    <div className="flex items-center gap-2">
      <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center shadow-sm">
        <img src={logoQulay} alt="Qulay Apteka" className="w-9 h-9 object-contain" />
      </div>
      <div>
        <span className="font-display font-bold text-sm text-primary block leading-tight">Qulay Apteka</span>
        <span className="text-[10px] text-muted-foreground">Zavod Panel</span>
      </div>
    </div>
  );

  const footerBlock = (showLabel: boolean) => (
    <div className="p-3 border-t border-sidebar-border">
      {showLabel && (
        <div className="mb-3 px-2">
          <p className="text-xs truncate text-sidebar-foreground/70">{user?.email}</p>
          <p className="text-xs text-primary font-semibold">Zavod egasi</p>
        </div>
      )}
      <div className="flex items-center gap-1">
        <button
          onClick={signOut}
          className="flex items-center gap-3 flex-1 px-3 py-2 rounded-lg text-sm text-sidebar-foreground hover:bg-sidebar-accent transition-colors"
        >
          <LogOut className="w-4 h-4" />
          {showLabel && <span>Chiqish</span>}
        </button>
        <NotificationBell />
      </div>
    </div>
  );

  if (isMobile) {
    return (
      <>
        <div className="fixed top-0 left-0 right-0 h-14 bg-sidebar border-b border-sidebar-border flex items-center px-4 z-40">
          <button onClick={() => setMobileOpen(true)} className="p-2 rounded-md hover:bg-sidebar-accent transition-colors">
            <Menu className="w-5 h-5 text-sidebar-foreground" />
          </button>
          <div className="flex items-center gap-2 ml-3">{logoBlock}</div>
        </div>
        {mobileOpen && <div className="fixed inset-0 bg-black/50 z-50" onClick={() => setMobileOpen(false)} />}
        <aside className={cn("fixed left-0 top-0 h-screen w-[260px] bg-sidebar text-sidebar-foreground border-r border-sidebar-border flex flex-col z-50 transition-transform duration-300", mobileOpen ? "translate-x-0" : "-translate-x-full")}>
          <div className="flex items-center justify-between p-4 border-b border-sidebar-border">
            {logoBlock}
            <button onClick={() => setMobileOpen(false)} className="p-1.5 rounded-md hover:bg-sidebar-accent"><X className="w-4 h-4" /></button>
          </div>
          <nav className="flex-1 py-4 px-2 space-y-1 overflow-y-auto">{renderNavItems(true)}</nav>
          {footerBlock(true)}
        </aside>
      </>
    );
  }

  return (
    <aside className={cn("fixed left-0 top-0 h-screen bg-sidebar text-sidebar-foreground border-r border-sidebar-border flex flex-col transition-all duration-300 z-50", collapsed ? "w-[68px]" : "w-[260px]")}>
      <div className="flex items-center justify-between p-4 border-b border-sidebar-border">
        {!collapsed && logoBlock}
        <button onClick={() => setCollapsed(!collapsed)} className="p-1.5 rounded-md hover:bg-sidebar-accent transition-colors">
          {collapsed ? <Menu className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
      </div>
      <nav className="flex-1 py-4 px-2 space-y-1 overflow-y-auto">{renderNavItems(!collapsed)}</nav>
      {footerBlock(!collapsed)}
    </aside>
  );
};

export default FactoryOwnerSidebar;

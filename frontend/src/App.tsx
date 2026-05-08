import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/hooks/useAuth";
import ProtectedRoute from "@/components/ProtectedRoute";
import AppLayout from "@/components/layout/AppLayout";
import OwnerLayout from "@/components/layout/OwnerLayout";
import LandingPage from "./pages/LandingPage";
import Auth from "./pages/Auth";
import Index from "./pages/Index";
import Dashboard from "./pages/Dashboard";
import Medicines from "./pages/Medicines";
import Inventory from "./pages/Inventory";
import Sales from "./pages/Sales";
import UsersPage from "./pages/UsersPage";
import Reports from "./pages/Reports";
import SalesPos from "./pages/SalesPos";
import DebtLedger from "./pages/DebtLedger";
import ReceiptView from "./pages/ReceiptView";
import Marketplace from "./pages/Marketplace";
import Orders from "./pages/Orders";
import Branches from "./pages/Branches";
import PharmacySubscription from "./pages/PharmacySubscription";
import OwnerDashboard from "./pages/owner/OwnerDashboard";
import PharmacyManagement from "./pages/owner/PharmacyManagement";
import FactoryManagement from "./pages/owner/FactoryManagement";
import BranchManagement from "./pages/owner/BranchManagement";
import TariffPlans from "./pages/owner/TariffPlans";
import OwnerUsers from "./pages/owner/OwnerUsers";
import OwnerReports from "./pages/owner/OwnerReports";
import OwnerMedicines from "./pages/owner/OwnerMedicines";
import OwnerInventory from "./pages/owner/OwnerInventory";
import OwnerSales from "./pages/owner/OwnerSales";
import OwnerOrders from "./pages/owner/OwnerOrders";
import OwnerSubscriptionPayments from "./pages/owner/OwnerSubscriptionPayments";
import FactoryOwnerLayout from "./components/layout/FactoryOwnerLayout";
import FactoryDashboard from "./pages/factory/FactoryDashboard";
import FactoryProducts from "./pages/factory/FactoryProducts";
import FactoryMedicines from "./pages/factory/FactoryMedicines";
import FactoryOrders from "./pages/factory/FactoryOrders";
import FactoryReports from "./pages/factory/FactoryReports";
import FactoryInventory from "./pages/factory/FactoryInventory";
import FactorySubscription from "./pages/factory/FactorySubscription";
import Campaigns from "./pages/Campaigns";
import BranchReports from "./pages/BranchReports";
import Blocked from "./pages/Blocked";
import NotFound from "./pages/NotFound";


const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter future={{ v7_relativeSplatPath: true, v7_startTransition: true }}>
        <AuthProvider>
          <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/landing" element={<LandingPage />} />
            <Route path="/auth" element={<Auth />} />
            <Route path="/receipt/:id" element={<ReceiptView />} />
            
            {/* Owner Panel */}
            <Route
              element={
                <ProtectedRoute requiredRole="owner">
                  <OwnerLayout />
                </ProtectedRoute>
              }
            >
              <Route path="/owner/dashboard" element={<OwnerDashboard />} />
              <Route path="/owner/sales" element={<OwnerSales />} />
              <Route path="/owner/pharmacies" element={<PharmacyManagement />} />
              <Route path="/owner/factories" element={<FactoryManagement />} />
              <Route path="/owner/branches" element={<BranchManagement />} />
              <Route path="/owner/marketplace" element={<Marketplace />} />
              <Route path="/owner/orders" element={<OwnerOrders />} />
              <Route path="/owner/products" element={<Marketplace />} />
              <Route path="/owner/tariffs" element={<TariffPlans />} />
              <Route path="/owner/subscription-payments" element={<OwnerSubscriptionPayments />} />
              <Route path="/owner/users" element={<OwnerUsers />} />
              <Route path="/owner/reports" element={<OwnerReports />} />
              <Route path="/owner/medicines" element={<OwnerMedicines />} />
              <Route path="/owner/inventory" element={<OwnerInventory />} />
            </Route>
            {/* Factory Owner Panel */}
            <Route
              element={
                <ProtectedRoute requiredPanel="factory">
                  <FactoryOwnerLayout />
                </ProtectedRoute>
              }
            >
              <Route path="/factory/dashboard" element={<FactoryDashboard />} />
              <Route path="/factory/medicines" element={<FactoryMedicines />} />
              <Route path="/factory/products"  element={<FactoryProducts />} />
              <Route path="/factory/inventory" element={<FactoryInventory />} />
              <Route path="/factory/orders"      element={<FactoryOrders />} />
              <Route path="/factory/marketplace" element={<Marketplace />} />
              <Route path="/factory/subscription" element={<FactorySubscription />} />
              <Route path="/factory/reports"   element={<FactoryReports />} />
            </Route>
            <Route
              element={
                <ProtectedRoute requiredPanel="pharmacy">
                  <AppLayout />
                </ProtectedRoute>
              }
            >
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/pos" element={<SalesPos />} />
              <Route path="/sales" element={<Sales />} />
              <Route path="/medicines" element={<Medicines />} />
              <Route path="/inventory" element={<Inventory />} />
              <Route path="/branches" element={<Branches />} />
              <Route path="/debts" element={<DebtLedger />} />
              <Route path="/marketplace" element={<Marketplace />} />
              <Route path="/orders" element={<Orders />} />
              <Route path="/campaigns" element={<Campaigns />} />
              <Route path="/subscription" element={<PharmacySubscription />} />
              <Route path="/users" element={<UsersPage />} />
              <Route path="/reports" element={<Reports />} />
              <Route path="/branch-reports" element={<BranchReports />} />
            </Route>
            <Route path="/blocked" element={<Blocked />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;

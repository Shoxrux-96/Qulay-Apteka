import { Outlet } from "react-router-dom";
import FactoryOwnerSidebar from "./FactoryOwnerSidebar";
import { useIsMobile } from "@/hooks/use-mobile";

const FactoryOwnerLayout = () => {
  const isMobile = useIsMobile();

  return (
    <div className="min-h-screen bg-background">
      <FactoryOwnerSidebar />
      <main className={isMobile ? "pt-14 p-4" : "ml-[260px] p-6 transition-all duration-300"}>
        <Outlet />
      </main>
    </div>
  );
};

export default FactoryOwnerLayout;

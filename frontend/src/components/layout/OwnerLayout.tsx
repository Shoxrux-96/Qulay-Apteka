import { Outlet } from "react-router-dom";
import OwnerSidebar from "./OwnerSidebar";
import { useIsMobile } from "@/hooks/use-mobile";

const OwnerLayout = () => {
  const isMobile = useIsMobile();

  return (
    <div className="min-h-screen bg-background">
      <OwnerSidebar />
      <main className={isMobile ? "pt-14 p-4" : "ml-[260px] p-6 transition-all duration-300"}>
        <Outlet />
      </main>
    </div>
  );
};

export default OwnerLayout;

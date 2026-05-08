import { useState, useEffect } from "react";
import { Bell } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface Notif {
  id: string;
  title: string;
  message: string;
  notif_type: string;
  is_read: boolean;
  created_at: string;
}

const typeColor: Record<string, string> = {
  warning: "bg-orange-50 border-orange-200",
  blocked: "bg-red-50 border-red-200",
  info: "bg-blue-50 border-blue-200",
};

const NotificationBell = () => {
  const { role } = useAuth();
  const [open, setOpen] = useState(false);
  const [notifs, setNotifs] = useState<Notif[]>([]);
  const [unread, setUnread] = useState(0);

  const fetchCount = async () => {
    try {
      const data = await api.get<{ count: number }>("/notifications/unread-count");
      setUnread(data.count);
    } catch {
      // ignore
    }
  };

  const fetchNotifs = async () => {
    try {
      const data = await api.get<Notif[]>("/notifications?limit=20");
      setNotifs(data);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    fetchCount();
    const interval = setInterval(fetchCount, 60_000); // refresh every minute
    return () => clearInterval(interval);
  }, []);

  const handleOpen = async (val: boolean) => {
    setOpen(val);
    if (val) {
      await fetchNotifs();
    }
  };

  const markAllRead = async () => {
    await api.patch("/notifications/read-all");
    setUnread(0);
    setNotifs((prev) => prev.map((n) => ({ ...n, is_read: true })));
  };

  const markRead = async (id: string) => {
    await api.patch(`/notifications/${id}/read`);
    setNotifs((prev) =>
      prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
    );
    setUnread((c) => Math.max(0, c - 1));
  };

  return (
    <Popover open={open} onOpenChange={handleOpen}>
      <PopoverTrigger asChild>
        <button className="relative p-2 rounded-lg hover:bg-sidebar-accent transition-colors">
          <Bell className="w-5 h-5 text-sidebar-foreground" />
          {unread > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] rounded-full bg-destructive text-[10px] text-white flex items-center justify-center font-bold px-1">
              {unread > 99 ? "99+" : unread}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[340px] p-0">
        <div className="flex items-center justify-between px-4 py-3 border-b">
          <span className="font-semibold text-sm">Xabarnomalar</span>
          {unread > 0 && (
            <Button variant="ghost" size="sm" className="text-xs h-6 px-2" onClick={markAllRead}>
              Hammasini o'qildi deb belgilash
            </Button>
          )}
        </div>
        <div className="max-h-[360px] overflow-y-auto divide-y">
          {notifs.length === 0 ? (
            <div className="py-8 text-center text-muted-foreground text-sm">
              Xabarnomalar yo'q
            </div>
          ) : (
            notifs.map((n) => (
              <div
                key={n.id}
                onClick={() => !n.is_read && markRead(n.id)}
                className={cn(
                  "px-4 py-3 cursor-pointer transition-colors",
                  !n.is_read ? "bg-muted/50" : "",
                  "hover:bg-muted/30"
                )}
              >
                <div className="flex items-start gap-2">
                  <div className="flex-1 min-w-0">
                    <p className={cn("text-sm font-medium truncate", !n.is_read && "font-semibold")}>
                      {n.title}
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
                      {n.message}
                    </p>
                    <p className="text-[10px] text-muted-foreground mt-1">
                      {new Date(n.created_at).toLocaleDateString("uz-UZ", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                  </div>
                  {!n.is_read && (
                    <span className="mt-1 w-2 h-2 rounded-full bg-primary flex-shrink-0" />
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
};

export default NotificationBell;

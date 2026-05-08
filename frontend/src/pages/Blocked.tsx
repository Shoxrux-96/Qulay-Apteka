import { ShieldOff, Phone } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";

const Blocked = () => {
  const { signOut } = useAuth();

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="max-w-md w-full text-center space-y-6">
        <div className="flex justify-center">
          <div className="w-20 h-20 rounded-full bg-destructive/10 flex items-center justify-center">
            <ShieldOff className="w-10 h-10 text-destructive" />
          </div>
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl font-bold text-destructive">Tizim bloklanган</h1>
          <p className="text-muted-foreground">
            Oylik obuna to'lovi amalga oshirilmagan. Tizimdan foydalanish vaqtincha to'xtatilgan.
          </p>
        </div>

        <div className="bg-muted rounded-xl p-4 text-left space-y-2">
          <p className="text-sm font-medium">Nima qilish kerak?</p>
          <ol className="text-sm text-muted-foreground list-decimal list-inside space-y-1">
            <li>Obuna to'lovini amalga oshiring</li>
            <li>To'lovni administrator bilan tasdiqlating</li>
            <li>Tizim avtomatik ravishda faollashadi</li>
          </ol>
        </div>

        <div className="flex items-center gap-2 justify-center text-sm text-muted-foreground">
          <Phone className="w-4 h-4" />
          <span>Aloqa uchun administrator bilan bog'laning</span>
        </div>

        <Button variant="outline" onClick={signOut} className="w-full">
          Chiqish
        </Button>
      </div>
    </div>
  );
};

export default Blocked;

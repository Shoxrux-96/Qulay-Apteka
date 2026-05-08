import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { api, setTokens, clearTokens, getToken } from "@/lib/api";

export interface AppUser {
  id: string;
  email: string;
  full_name: string;
  phone?: string;
  pharmacy_id?: string;
  branch_id?: string;
  factory_id?: string;
  is_active: boolean;
  role?: string;
}

interface AuthContextType {
  user: AppUser | null;
  loading: boolean;
  role: string | null;
  signOut: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  role: null,
  signOut: () => {},
  refreshUser: async () => {},
});

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [role, setRole] = useState<string | null>(null);

  const loadUser = async () => {
    const token = getToken();
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      const me = await api.get<AppUser>("/auth/me");
      setUser(me);
      setRole(me.role ?? null);
    } catch {
      clearTokens();
      setUser(null);
      setRole(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUser();
  }, []);

  const signOut = () => {
    clearTokens();
    setUser(null);
    setRole(null);
  };

  const refreshUser = async () => {
    await loadUser();
  };

  return (
    <AuthContext.Provider value={{ user, loading, role, signOut, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);

export const loginWithApi = async (email: string, password: string) => {
  const data = await api.post<{
    access_token: string;
    refresh_token: string;
    user_id: string;
    email: string;
    full_name: string;
    role: string | null;
    branch_id?: string | null;
  }>("/auth/login", { email, password });
  setTokens(data.access_token, data.refresh_token);
  return data;
};

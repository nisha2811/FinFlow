import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import api, { TOKEN_KEY, UNAUTHORIZED_EVENT } from "../api/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem(TOKEN_KEY)));

  const clear = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setUser(null);
  }, []);

  // Restore the session from the stored token.
  useEffect(() => {
    if (!localStorage.getItem(TOKEN_KEY)) return undefined;
    let active = true;
    api
      .get("/auth/profile")
      .then((res) => active && setUser(res.data))
      .catch(() => active && clear())
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [clear]);

  // An expired/invalid token anywhere in the app signs the user out.
  useEffect(() => {
    const handler = () => clear();
    window.addEventListener(UNAUTHORIZED_EVENT, handler);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, handler);
  }, [clear]);

  const login = useCallback(async (email, password) => {
    const body = new URLSearchParams({ username: email.trim(), password });
    const { data } = await api.post("/auth/login", body);
    localStorage.setItem(TOKEN_KEY, data.access_token);
    const profile = { id: data.id, name: data.name, email: data.email, role: data.role };
    setUser(profile);
    return profile;
  }, []);

  const logout = useCallback(() => clear(), [clear]);
  const updateUser = useCallback((patch) => setUser((current) => (current ? { ...current, ...patch } : current)), []);

  const value = useMemo(
    () => ({ user, role: user?.role ?? null, isAuthenticated: Boolean(user), loading, login, logout, updateUser }),
    [user, loading, login, logout, updateUser],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside <AuthProvider>");
  return context;
}

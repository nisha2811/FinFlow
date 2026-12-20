import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import api from "../api/api";
import { useAuth } from "./AuthContext";

const FALLBACK = {
  categories: ["Food", "Travel", "Accommodation", "Medical", "Office", "Software", "Training", "Other"],
  exchange_rates: { INR: 1 },
  admin_approval_threshold: 0,
  escalation_days: 0,
  budget_warning_percent: 80,
};

const SettingsContext = createContext({ ...FALLBACK, currencies: Object.keys(FALLBACK.exchange_rates), refresh: () => {} });

/** Organisation-wide options (categories, currencies, thresholds) managed by the administrator. */
export function SettingsProvider({ children }) {
  const { isAuthenticated } = useAuth();
  const [settings, setSettings] = useState(FALLBACK);

  const refresh = useCallback(async () => {
    try { setSettings({ ...FALLBACK, ...(await api.get("/settings/public")).data }); } catch { /* keep defaults */ }
  }, []);

  useEffect(() => { if (isAuthenticated) refresh(); }, [isAuthenticated, refresh]);

  const value = useMemo(() => ({ ...settings, currencies: Object.keys(settings.exchange_rates), refresh }), [settings, refresh]);
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export const useSettings = () => useContext(SettingsContext);

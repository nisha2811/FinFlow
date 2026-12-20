import { useCallback, useEffect, useRef, useState } from "react";
import api from "../api/api";
import { getErrorMessage } from "../utils/errors";
import { useDebounce } from "./useDebounce";

const DEFAULTS = { q: "", status: "", category: "", date_from: "", date_to: "", employee_id: "", department: "", page: 1, limit: 10, sort_by: "created_at", order: "desc" };

const clean = (filters) => Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== "" && v != null));

/** Server-side filtered, sorted and paginated expense list. */
export function useExpenses(initial = {}) {
  const [filters, setFilters] = useState({ ...DEFAULTS, ...initial });
  const [result, setResult] = useState({ data: [], total: 0, pages: 1, summary: null });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const debouncedQ = useDebounce(filters.q);
  const request = useRef(0);

  const params = { ...filters, q: debouncedQ };
  const key = JSON.stringify(params);

  const load = useCallback(async () => {
    const id = ++request.current;
    setLoading(true);
    try {
      const { data } = await api.get("/expenses", { params: clean(JSON.parse(key)) });
      if (id === request.current) { setResult(data); setError(""); }
    } catch (e) {
      if (id === request.current) setError(getErrorMessage(e, "Could not load expenses"));
    } finally {
      if (id === request.current) setLoading(false);
    }
  }, [key]);

  useEffect(() => { load(); }, [load]);

  // Any filter change except paging returns to page 1.
  const update = useCallback((patch) => {
    setFilters((current) => ({ ...current, ...patch, page: "page" in patch ? patch.page : 1 }));
  }, []);

  const reset = useCallback(() => setFilters((c) => ({ ...DEFAULTS, ...initial, limit: c.limit })), []); // eslint-disable-line react-hooks/exhaustive-deps

  return { filters, update, reset, ...result, loading, error, reload: load, exportParams: clean({ ...filters, q: debouncedQ, page: undefined, limit: undefined, sort_by: undefined, order: undefined }) };
}

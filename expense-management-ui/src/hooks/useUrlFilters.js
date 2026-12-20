import { useSearchParams } from "react-router-dom";

/** Initial list filters from the URL (used by chart drill-downs and deep links). */
export function useUrlFilters(defaults = {}) {
  const [params] = useSearchParams();
  const out = { ...defaults };
  for (const key of ["status", "category", "employee_id", "department", "date_from", "date_to", "q"]) {
    if (params.has(key)) out[key] = params.get(key);
  }
  return out;
}

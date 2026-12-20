import { useEffect, useState } from "react";
import api from "../api/api";
import { useDebounce } from "./useDebounce";

/** Debounced pre-submission policy/budget check. */
export function usePolicyCheck({ category, amount, currency, expenseDate, employeeId, expenseId, enabled = true }) {
  const [check, setCheck] = useState(null);
  const key = useDebounce(JSON.stringify([category, amount, currency, expenseDate, employeeId, expenseId]), 500);

  useEffect(() => {
    const [cat, amt, cur, date, emp, id] = JSON.parse(key);
    if (!enabled || !cat || !(Number(amt) > 0)) { setCheck(null); return undefined; }
    let active = true;
    api.post("/policies/check", { category: cat, amount: Number(amt), currency: cur || "INR", expense_date: date || null, employee_id: emp || null, expense_id: id || null })
      .then((r) => active && setCheck(r.data))
      .catch(() => active && setCheck(null));
    return () => { active = false; };
  }, [key, enabled]);

  return check;
}

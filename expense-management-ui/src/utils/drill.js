/** Build a list URL that drills into one calendar month ("YYYY-MM") from a chart. */
export function drillToMonth(role, month) {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(y, m, 0).getDate();
  const base = role === "EMPLOYEE" ? "/expenses" : "/approvals";
  return `${base}?status=&date_from=${month}-01&date_to=${month}-${String(last).padStart(2, "0")}`;
}

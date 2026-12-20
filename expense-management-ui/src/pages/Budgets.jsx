import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, InputAdornment, LinearProgress, MenuItem, Switch, FormControlLabel, Tab, Tabs, TextField, Tooltip, Typography } from "@mui/material";
import AccountBalanceWalletRoundedIcon from "@mui/icons-material/AccountBalanceWalletRounded";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import ChevronLeftRoundedIcon from "@mui/icons-material/ChevronLeftRounded";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import GavelRoundedIcon from "@mui/icons-material/GavelRounded";
import api from "../api/api";
import BudgetBar from "../components/BudgetBar";
import ConfirmDialog from "../components/ConfirmDialog";
import EmptyState from "../components/EmptyState";
import PageHeader from "../components/PageHeader";
import { RowsSkeleton } from "../components/Skeletons";
import Surface from "../components/Surface";
import { Item, Stagger } from "../components/motion";
import { useAuth } from "../context/AuthContext";
import { useSettings } from "../context/SettingsContext";
import { useToast } from "../context/ToastContext";
import { getErrorMessage } from "../utils/errors";
import { formatCurrency, formatCurrencyWhole } from "../utils/format";

const monthKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

/* ------------------------------------------------------------------ planner calculator */
function Stat({ label, value, sub }) {
  return (
    <Box sx={{ p: 2, borderRadius: 3, bgcolor: "action.hover" }}>
      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, textTransform: "uppercase", letterSpacing: ".05em" }}>{label}</Typography>
      <Typography variant="h6" sx={{ fontVariantNumeric: "tabular-nums" }}>{value}</Typography>
      {sub && <Typography variant="caption" color="text.secondary">{sub}</Typography>}
    </Box>
  );
}

function Planner({ budgets, month }) {
  const [choice, setChoice] = useState("custom");
  const [budget, setBudget] = useState("50000");
  const [spent, setSpent] = useState("12000");
  const [planned, setPlanned] = useState("0");

  const now = new Date();
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const isCurrentMonth = monthKey(month) === monthKey(now);
  const day = isCurrentMonth ? now.getDate() : daysInMonth;
  const daysLeft = isCurrentMonth ? daysInMonth - day + 1 : 0;
  const monthEnded = !isCurrentMonth;

  useEffect(() => {
    if (choice === "custom") return;
    const selected = budgets.find((item) => item.id === choice);
    if (selected) {
      setBudget(String(selected.amount));
      setSpent(String(selected.spent));
    } else {
      setChoice("custom");
    }
  }, [budgets, choice]);

  const pick = (id) => {
    setChoice(id);
    const b = budgets.find((x) => x.id === id);
    if (b) { setBudget(String(b.amount)); setSpent(String(b.spent)); setPlanned("0"); }
  };

  const validBudget = Number.isFinite(Number(budget)) && Number(budget) > 0;
  const validSpent = spent.trim() !== "" && Number.isFinite(Number(spent)) && Number(spent) >= 0;
  const validPlanned = planned.trim() !== "" && Number.isFinite(Number(planned)) && Number(planned) >= 0;
  const valid = validBudget && validSpent && validPlanned;
  const B = valid ? Number(budget) : 0, S = valid ? Number(spent) : 0, P = valid ? Number(planned) : 0;
  const remaining = B - S;
  const burn = day ? S / day : 0;
  const projected = monthEnded ? S + P : burn * daysInMonth + P;
  const safeDaily = daysLeft ? Math.max(0, B - S - P) / daysLeft : null;
  const afterPlan = remaining - P;
  const pct = B ? (S / B) * 100 : 0;
  const pctAfter = B ? ((S + P) / B) * 100 : 0;
  const verdict = !valid ? ["error", "Enter a budget greater than zero and non-negative spending amounts."]
    : remaining < 0 ? ["error", `You're already ${formatCurrencyWhole(-remaining)} over budget${P > 0 ? `; this plan adds another ${formatCurrencyWhole(P)}.` : "."}`]
    : afterPlan < 0 ? ["error", `This plan puts you ${formatCurrencyWhole(-afterPlan)} over budget.`]
    : projected > B ? ["warning", `At your current pace you'll overshoot by about ${formatCurrencyWhole(projected - B)} by month-end.`]
    : monthEnded
      ? ["success", `The selected month closed with ${formatCurrencyWhole(B - S)} left. The what-if plan is not included in actual spending.`]
      : ["success", `You're on track — about ${formatCurrencyWhole(B - projected)} should remain at month-end, including your what-if amount.`];

  return (
    <Box sx={{ display: "grid", gap: 3, gridTemplateColumns: { xs: "1fr", lg: "1fr 1.2fr" }, alignItems: "start" }}>
      <Surface sx={{ p: 3, display: "grid", gap: 2.25 }}>
        <Typography variant="h6" sx={{ fontSize: "1.05rem" }}>Budget calculator</Typography>
        <TextField select size="small" label="Start from" value={choice} onChange={(e) => pick(e.target.value)}>
          <MenuItem value="custom">Custom numbers</MenuItem>
          {budgets.map((b) => <MenuItem key={b.id} value={b.id}>{b.name || b.scope_label}</MenuItem>)}
        </TextField>
        {[
          ["Monthly budget", budget, setBudget, validBudget],
          ["Spent so far this month", spent, setSpent, validSpent],
          ["What if I spend…", planned, setPlanned, validPlanned],
        ].map(([label, v, set, fieldValid]) => (
          <TextField key={label} label={label} type="number" value={v} error={!fieldValid} helperText={!fieldValid ? (label === "Monthly budget" ? "Enter an amount greater than zero." : "Amount cannot be negative.") : " "}
            onChange={(e) => { set(e.target.value); if (label !== "What if I spend…") setChoice("custom"); }}
            slotProps={{ input: { startAdornment: <InputAdornment position="start">₹</InputAdornment> }, htmlInput: { min: label === "Monthly budget" ? 0.01 : 0, step: "0.01" } }} />
        ))}
        <Typography variant="caption" color="text.secondary">
          {monthEnded ? `${month.toLocaleDateString("en-IN", { month: "long", year: "numeric" })} · period ended` : `Day ${day} of ${daysInMonth} · ${daysLeft} day${daysLeft === 1 ? "" : "s"} left including today`}
        </Typography>
      </Surface>
      <Surface sx={{ p: 3, display: "grid", gap: 2.25 }}>
        <Box>
          <Box sx={{ display: "flex", justifyContent: "space-between", mb: 0.75 }}>
            <Typography sx={{ fontWeight: 700 }}>{valid ? `${formatCurrencyWhole(S)} of ${formatCurrencyWhole(B)}` : "Enter valid amounts to calculate"}</Typography>
            <Typography sx={{ fontWeight: 700 }} color={pct > 100 ? "error.main" : "text.primary"}>{valid ? `${pct.toFixed(0)}%` : "—"}</Typography>
          </Box>
          <Box sx={{ position: "relative" }}>
            <LinearProgress variant="determinate" value={valid ? Math.min(100, pctAfter) : 0} color="secondary" sx={{ height: 12, opacity: 0.5, position: "absolute", inset: 0, width: "100%" }} />
            <LinearProgress variant="determinate" value={valid ? Math.min(100, pct) : 0} color={pct >= 100 ? "error" : pct >= 80 ? "warning" : "primary"} sx={{ height: 12, bgcolor: "transparent" }} />
          </Box>
          {valid && P > 0 && <Typography variant="caption" color="text.secondary">Lighter bar shows the effect of the planned {formatCurrencyWhole(P)}.</Typography>}
        </Box>
        <Box sx={{ display: "grid", gap: 1.5, gridTemplateColumns: { xs: "1fr 1fr", sm: "repeat(3, 1fr)" } }}>
          <Stat label="Left now" value={valid ? formatCurrencyWhole(remaining) : "—"} />
          <Stat label="Left after plan" value={valid ? formatCurrencyWhole(afterPlan) : "—"} sub={valid ? `${pctAfter.toFixed(0)}% used` : undefined} />
          <Stat label="Safe per day" value={valid && safeDaily != null ? formatCurrency(safeDaily) : "—"} sub={monthEnded ? "period ended" : "after the what-if plan"} />
          <Stat label="Daily average so far" value={valid ? formatCurrency(burn) : "—"} />
          <Stat label={monthEnded ? "Actual spend + plan" : "Projected month-end"} value={valid ? formatCurrencyWhole(projected) : "—"} />
          <Stat label={projected > B ? "Projected overrun" : "Projected surplus"} value={valid ? formatCurrencyWhole(Math.abs(B - projected)) : "—"} />
        </Box>
        <Alert severity={verdict[0]}>{verdict[1]}</Alert>
      </Surface>
    </Box>
  );
}

/* ------------------------------------------------------------------ dialogs (admin) */
function BudgetDialog({ open, initial, onClose, onSaved }) {
  const toast = useToast();
  const { categories } = useSettings();
  const [form, setForm] = useState(null);
  const [people, setPeople] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) {
      setForm(initial ? { name: initial.name || "", scope_type: initial.scope_type, scope_id: initial.scope_id || "", category: initial.category || "", amount: String(initial.amount), is_active: initial.is_active }
        : { name: "", scope_type: "ORG", scope_id: "", category: "", amount: "", is_active: true });
      setError("");
      api.get("/auth/users", { params: { is_active: true } }).then((r) => setPeople(r.data)).catch(() => {});
    }
  }, [open, initial]);

  if (!form) return null;
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const pool = people.filter((p) => p.role === (form.scope_type === "TEAM" ? "MANAGER" : "EMPLOYEE"));

  const save = async () => {
    setSaving(true);
    setError("");
    try {
      const body = { ...form, amount: Number(form.amount), scope_id: form.scope_id || null, category: form.category || null, name: form.name.trim() || null };
      initial ? await api.put(`/budgets/${initial.id}`, body) : await api.post("/budgets", body);
      toast.success("Budget saved");
      onSaved();
    } catch (e) { setError(getErrorMessage(e)); }
    finally { setSaving(false); }
  };

  return (
    <Dialog open={open} onClose={() => !saving && onClose()} fullWidth maxWidth="sm">
      <DialogTitle>{initial ? "Edit budget" : "New monthly budget"}</DialogTitle>
      <DialogContent sx={{ display: "grid", gap: 2.25, pt: "12px !important" }}>
        {error && <Alert severity="error">{error}</Alert>}
        <TextField label="Name (optional)" value={form.name} onChange={set("name")} />
        <TextField select label="Applies to" value={form.scope_type} onChange={(e) => setForm({ ...form, scope_type: e.target.value, scope_id: "" })} disabled={Boolean(initial)}>
          <MenuItem value="ORG">Whole company</MenuItem><MenuItem value="CATEGORY">A category</MenuItem><MenuItem value="TEAM">A team (manager)</MenuItem><MenuItem value="EMPLOYEE">One employee</MenuItem>
        </TextField>
        {(form.scope_type === "TEAM" || form.scope_type === "EMPLOYEE") && (
          <TextField select label={form.scope_type === "TEAM" ? "Manager" : "Employee"} value={form.scope_id} onChange={set("scope_id")} disabled={Boolean(initial)}>
            {pool.map((p) => <MenuItem key={p.id} value={p.id}>{p.name}</MenuItem>)}
          </TextField>
        )}
        <TextField select label={form.scope_type === "CATEGORY" ? "Category" : "Only count category (optional)"} value={form.category} onChange={set("category")}>
          {form.scope_type !== "CATEGORY" && <MenuItem value="">All categories</MenuItem>}
          {categories.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}
        </TextField>
        <TextField label="Monthly amount" type="number" value={form.amount} onChange={set("amount")} slotProps={{ input: { startAdornment: <InputAdornment position="start">₹</InputAdornment> } }} />
        <FormControlLabel control={<Switch checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />} label="Active" />
      </DialogContent>
      <DialogActions sx={{ p: 3, pt: 1 }}><Button color="inherit" onClick={onClose} disabled={saving}>Cancel</Button><Button variant="contained" onClick={save} disabled={saving || !(Number(form.amount) > 0)}>{saving ? "Saving…" : "Save budget"}</Button></DialogActions>
    </Dialog>
  );
}

function PolicyDialog({ open, initial, onClose, onSaved }) {
  const toast = useToast();
  const { categories } = useSettings();
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (open) { setForm(initial ? { name: initial.name, category: initial.category || "", max_amount: String(initial.max_amount), action: initial.action, is_active: initial.is_active } : { name: "", category: "", max_amount: "", action: "FLAG", is_active: true }); setError(""); }
  }, [open, initial]);
  if (!form) return null;
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const save = async () => {
    setSaving(true);
    try {
      const body = { ...form, max_amount: Number(form.max_amount), category: form.category || null };
      initial ? await api.put(`/policies/${initial.id}`, body) : await api.post("/policies", body);
      toast.success("Policy saved");
      onSaved();
    } catch (e) { setError(getErrorMessage(e)); }
    finally { setSaving(false); }
  };
  return (
    <Dialog open={open} onClose={() => !saving && onClose()} fullWidth maxWidth="sm">
      <DialogTitle>{initial ? "Edit policy" : "New spending policy"}</DialogTitle>
      <DialogContent sx={{ display: "grid", gap: 2.25, pt: "12px !important" }}>
        {error && <Alert severity="error">{error}</Alert>}
        <TextField label="Policy name" value={form.name} onChange={set("name")} placeholder="e.g. Meal allowance" />
        <TextField select label="Category" value={form.category} onChange={set("category")}><MenuItem value="">All categories</MenuItem>{categories.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}</TextField>
        <TextField label="Maximum per claim" type="number" value={form.max_amount} onChange={set("max_amount")} slotProps={{ input: { startAdornment: <InputAdornment position="start">₹</InputAdornment> } }} />
        <TextField select label="When exceeded" value={form.action} onChange={set("action")} helperText={form.action === "FLAG" ? "The claim is submitted but approvers see a violation badge." : "The claim is rejected automatically."}>
          <MenuItem value="FLAG">Flag for the approver</MenuItem><MenuItem value="REJECT">Reject automatically</MenuItem>
        </TextField>
        <FormControlLabel control={<Switch checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />} label="Active" />
      </DialogContent>
      <DialogActions sx={{ p: 3, pt: 1 }}><Button color="inherit" onClick={onClose} disabled={saving}>Cancel</Button><Button variant="contained" onClick={save} disabled={saving || form.name.trim().length < 2 || !(Number(form.max_amount) > 0)}>{saving ? "Saving…" : "Save policy"}</Button></DialogActions>
    </Dialog>
  );
}

/* ------------------------------------------------------------------ page */
export default function Budgets() {
  const { role } = useAuth();
  const toast = useToast();
  const admin = role === "ADMIN";
  const [tab, setTab] = useState(0);
  const [month, setMonth] = useState(new Date());
  const [budgets, setBudgets] = useState(null);
  const [policies, setPolicies] = useState(null);
  const [error, setError] = useState("");
  const [bDialog, setBDialog] = useState({ open: false, item: null });
  const [pDialog, setPDialog] = useState({ open: false, item: null });
  const [del, setDel] = useState(null); // { kind, item }

  const load = useCallback(async () => {
    try {
      const [b, p] = await Promise.all([api.get("/budgets", { params: { month: monthKey(month) } }), api.get("/policies")]);
      setBudgets(b.data); setPolicies(p.data); setError("");
    } catch (e) { setError(getErrorMessage(e, "Could not load budgets")); }
  }, [month]);
  useEffect(() => { load(); }, [load]);

  const isCurrent = monthKey(month) === monthKey(new Date());
  const totals = useMemo(() => (budgets || []).filter((b) => b.is_active).reduce((a, b) => ({ amount: a.amount + b.amount, spent: a.spent + b.spent }), { amount: 0, spent: 0 }), [budgets]);

  const remove = async () => {
    try { await api.delete(`/${del.kind}/${del.item.id}`); toast.success("Deleted"); setDel(null); load(); }
    catch (e) { toast.error(getErrorMessage(e)); }
  };

  return (
    <Stagger sx={{ display: "grid", gap: 3 }}>
      <PageHeader icon={AccountBalanceWalletRoundedIcon} title="Budgets & policies" subtitle="Track monthly spending against budgets, plan ahead, and see the company spending rules."
        actions={admin && (tab === 0 ? <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => setBDialog({ open: true, item: null })}>New budget</Button> : tab === 2 ? <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => setPDialog({ open: true, item: null })}>New policy</Button> : null)} />
      {error && <Alert severity="error">{error}</Alert>}
      <Item>
        <Surface sx={{ px: 2 }}>
          <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable">
            <Tab label="Budgets" /><Tab label="Planner calculator" /><Tab label={`Spending policies${policies ? ` (${policies.filter((p) => p.is_active).length})` : ""}`} />
          </Tabs>
        </Surface>
      </Item>

      {tab === 0 && (
        <>
          <Surface sx={{ p: 2, display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap" }}>
            <IconButton aria-label="Previous month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><ChevronLeftRoundedIcon /></IconButton>
            <Typography sx={{ fontWeight: 700, minWidth: 130, textAlign: "center" }}>{month.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</Typography>
            <IconButton aria-label="Next month" disabled={isCurrent} onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><ChevronRightRoundedIcon /></IconButton>
            <Box sx={{ flex: 1 }} />
            {budgets?.length > 0 && <Typography color="text.secondary">Across active budgets: <b>{formatCurrencyWhole(totals.spent)}</b> of {formatCurrencyWhole(totals.amount)}</Typography>}
          </Surface>
          {!budgets ? <Surface><RowsSkeleton rows={3} /></Surface> : budgets.length === 0 ? (
            <Surface><EmptyState icon={AccountBalanceWalletRoundedIcon} title="No budgets yet" description={admin ? "Create a monthly budget for the company, a category, a team or an employee." : "Your administrator hasn't set a budget for you yet."} action={admin && <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => setBDialog({ open: true, item: null })}>Create budget</Button>} /></Surface>
          ) : (
            <Box sx={{ display: "grid", gap: 2.5, gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" } }}>
              {budgets.map((b) => (
                <Item key={b.id}>
                  <Surface sx={{ p: 3, opacity: b.is_active ? 1 : 0.55 }}>
                    <BudgetBar budget={b} />
                    {admin && (
                      <Box sx={{ display: "flex", gap: 0.5, mt: 1.5, justifyContent: "flex-end", alignItems: "center" }}>
                        {!b.is_active && <Chip size="small" label="Inactive" sx={{ mr: "auto" }} />}
                        <Tooltip title="Edit"><IconButton size="small" onClick={() => setBDialog({ open: true, item: b })}><EditRoundedIcon fontSize="small" /></IconButton></Tooltip>
                        <Tooltip title="Delete"><IconButton size="small" color="error" onClick={() => setDel({ kind: "budgets", item: b })}><DeleteOutlineRoundedIcon fontSize="small" /></IconButton></Tooltip>
                      </Box>
                    )}
                  </Surface>
                </Item>
              ))}
            </Box>
          )}
        </>
      )}

      {tab === 1 && <Planner budgets={(budgets || []).filter((b) => b.is_active)} month={month} />}

      {tab === 2 && (
        !policies ? <Surface><RowsSkeleton rows={3} /></Surface> : policies.length === 0 ? (
          <Surface><EmptyState icon={GavelRoundedIcon} title="No spending policies" description={admin ? "Add per-claim limits that flag or auto-reject expenses." : "No limits are configured."} /></Surface>
        ) : (
          <Box sx={{ display: "grid", gap: 2.5, gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" } }}>
            {policies.map((p) => (
              <Item key={p.id}>
                <Surface sx={{ p: 3, opacity: p.is_active ? 1 : 0.55 }}>
                  <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 1 }}>
                    <Box><Typography sx={{ fontWeight: 700 }}>{p.name}</Typography><Typography variant="body2" color="text.secondary">{p.category || "All categories"}</Typography></Box>
                    <Chip size="small" color={p.action === "REJECT" ? "error" : "warning"} label={p.action === "REJECT" ? "Auto-reject" : "Flag"} />
                  </Box>
                  <Typography variant="h5" sx={{ my: 1.5 }}>≤ {formatCurrencyWhole(p.max_amount)} <Typography component="span" variant="body2" color="text.secondary">per claim</Typography></Typography>
                  {admin && (
                    <Box sx={{ display: "flex", gap: 0.5, justifyContent: "flex-end", alignItems: "center" }}>
                      {!p.is_active && <Chip size="small" label="Inactive" sx={{ mr: "auto" }} />}
                      <IconButton size="small" aria-label="Edit policy" onClick={() => setPDialog({ open: true, item: p })}><EditRoundedIcon fontSize="small" /></IconButton>
                      <IconButton size="small" aria-label="Delete policy" color="error" onClick={() => setDel({ kind: "policies", item: p })}><DeleteOutlineRoundedIcon fontSize="small" /></IconButton>
                    </Box>
                  )}
                </Surface>
              </Item>
            ))}
          </Box>
        )
      )}

      <BudgetDialog open={bDialog.open} initial={bDialog.item} onClose={() => setBDialog({ open: false, item: null })} onSaved={() => { setBDialog({ open: false, item: null }); load(); }} />
      <PolicyDialog open={pDialog.open} initial={pDialog.item} onClose={() => setPDialog({ open: false, item: null })} onSaved={() => { setPDialog({ open: false, item: null }); load(); }} />
      <ConfirmDialog open={Boolean(del)} tone="error" title={`Delete this ${del?.kind === "budgets" ? "budget" : "policy"}?`} message="This can't be undone." confirmLabel="Delete" onClose={() => setDel(null)} onConfirm={remove} />
    </Stagger>
  );
}

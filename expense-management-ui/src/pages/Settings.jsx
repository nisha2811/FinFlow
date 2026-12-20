import { useEffect, useState } from "react";
import { Alert, Box, Button, Chip, IconButton, InputAdornment, Skeleton, TextField, Typography } from "@mui/material";
import SettingsRoundedIcon from "@mui/icons-material/SettingsRounded";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import SaveRoundedIcon from "@mui/icons-material/SaveRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import api from "../api/api";
import PageHeader from "../components/PageHeader";
import Surface from "../components/Surface";
import { Item, Stagger } from "../components/motion";
import { useSettings } from "../context/SettingsContext";
import { useToast } from "../context/ToastContext";
import { getErrorMessage } from "../utils/errors";

function Section({ title, hint, children }) {
  return (
    <Item>
      <Surface sx={{ p: { xs: 2.5, md: 3.5 } }}>
        <Typography variant="h6" sx={{ fontSize: "1.05rem" }}>{title}</Typography>
        {hint && <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5 }}>{hint}</Typography>}
        {children}
      </Surface>
    </Item>
  );
}

const NUMBER_FIELDS = [
  ["Approval workflow", "Claims at or above the threshold need manager and admin approval. Unanswered manager reviews escalate to the admin.", [
    ["admin_approval_threshold", "Admin approval threshold (₹)", "0 disables two-level approval"],
    ["escalation_days", "Escalate after (days)", "0 disables escalation"],
  ]],
  ["Budgets & notifications", "", [
    ["budget_warning_percent", "Budget warning at (%)", "Show a warning when this much is used"],
    ["digest_hour_utc", "Daily digest hour (UTC)", "05:30 UTC = 11:00 IST"],
  ]],
  ["Security", "Applies to every account.", [
    ["login_max_attempts", "Failed logins before lockout", "3 – 20"],
    ["login_lockout_minutes", "Lockout duration (minutes)", "1 – 1440"],
  ]],
  ["Data retention", "Deleted expenses stay in the trash (restorable) for this long before being erased permanently.", [
    ["retention_days", "Trash retention (days)", "1 – 3650"],
    ["audit_retention_days", "Audit log retention (days)", "0 keeps it forever"],
  ]],
];

export default function Settings() {
  const toast = useToast();
  const { refresh } = useSettings();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [newCategory, setNewCategory] = useState("");
  const [newCurrency, setNewCurrency] = useState({ code: "", rate: "" });
  const [saving, setSaving] = useState(false);

  useEffect(() => { api.get("/settings").then((r) => setData(r.data)).catch((e) => setError(getErrorMessage(e, "Could not load settings"))); }, []);

  if (error) return <Alert severity="error">{error}</Alert>;
  if (!data) return <Box sx={{ display: "grid", gap: 3 }}><Skeleton variant="rounded" height={120} /><Skeleton variant="rounded" height={260} /></Box>;

  const set = (k, v) => setData((d) => ({ ...d, [k]: v }));
  const addCategory = () => {
    const name = newCategory.trim();
    if (name.length < 2 || data.categories.some((c) => c.toLowerCase() === name.toLowerCase())) return;
    set("categories", [...data.categories, name]);
    setNewCategory("");
  };
  const addCurrency = () => {
    const code = newCurrency.code.trim().toUpperCase();
    if (code.length !== 3 || !(Number(newCurrency.rate) > 0)) return;
    set("exchange_rates", { ...data.exchange_rates, [code]: Number(newCurrency.rate) });
    setNewCurrency({ code: "", rate: "" });
  };

  const save = async () => {
    setSaving(true);
    try {
      const payload = { ...data };
      for (const [, , fields] of NUMBER_FIELDS) for (const [key] of fields) payload[key] = Number(payload[key]);
      const res = await api.put("/settings", payload);
      setData(res.data);
      await refresh();
      toast.success("Settings saved");
    } catch (e) { toast.error(getErrorMessage(e, "Could not save settings")); }
    finally { setSaving(false); }
  };

  return (
    <Stagger sx={{ display: "grid", gap: 3, maxWidth: 980 }}>
      <PageHeader icon={SettingsRoundedIcon} title="Settings" subtitle="Organisation-wide rules. Changes apply immediately to everyone."
        actions={<Button variant="contained" startIcon={<SaveRoundedIcon />} onClick={save} disabled={saving}>{saving ? "Saving…" : "Save changes"}</Button>} />

      <Section title="Expense categories" hint="Employees pick from these when filing an expense.">
        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, mb: 2 }}>
          {data.categories.map((c) => <Chip key={c} label={c} onDelete={data.categories.length > 1 ? () => set("categories", data.categories.filter((x) => x !== c)) : undefined} />)}
        </Box>
        <Box sx={{ display: "flex", gap: 1.5, maxWidth: 420 }}>
          <TextField size="small" fullWidth label="New category" value={newCategory} onChange={(e) => setNewCategory(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addCategory())} />
          <Button variant="outlined" startIcon={<AddRoundedIcon />} onClick={addCategory}>Add</Button>
        </Box>
      </Section>

      <Section title="Currencies & exchange rates" hint="Rates are the value of one unit in INR. Each expense keeps the rate that applied when it was submitted.">
        <Box sx={{ display: "grid", gap: 1.5, gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, mb: 2 }}>
          {Object.entries(data.exchange_rates).map(([code, rate]) => (
            <TextField key={code} size="small" label={code} type="number" value={rate} disabled={code === "INR"} onChange={(e) => set("exchange_rates", { ...data.exchange_rates, [code]: e.target.value })}
              slotProps={{ input: { startAdornment: <InputAdornment position="start">1 {code} = ₹</InputAdornment>, endAdornment: code !== "INR" && <IconButton size="small" aria-label={`Remove ${code}`} onClick={() => { const next = { ...data.exchange_rates }; delete next[code]; set("exchange_rates", next); }}><DeleteOutlineRoundedIcon fontSize="small" /></IconButton> } }} />
          ))}
        </Box>
        <Box sx={{ display: "flex", gap: 1.5, maxWidth: 460 }}>
          <TextField size="small" label="Code" placeholder="CHF" value={newCurrency.code} onChange={(e) => setNewCurrency({ ...newCurrency, code: e.target.value })} sx={{ width: 110 }} slotProps={{ htmlInput: { maxLength: 3 } }} />
          <TextField size="small" label="Rate in INR" type="number" value={newCurrency.rate} onChange={(e) => setNewCurrency({ ...newCurrency, rate: e.target.value })} />
          <Button variant="outlined" startIcon={<AddRoundedIcon />} onClick={addCurrency}>Add</Button>
        </Box>
      </Section>

      {NUMBER_FIELDS.map(([title, hint, fields]) => (
        <Section key={title} title={title} hint={hint}>
          <Box sx={{ display: "grid", gap: 2.5, gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" } }}>
            {fields.map(([key, label, help]) => <TextField key={key} label={label} type="number" value={data[key]} onChange={(e) => set(key, e.target.value)} helperText={help} />)}
          </Box>
        </Section>
      ))}
    </Stagger>
  );
}

import { Box, InputAdornment, MenuItem, TextField, Typography } from "@mui/material";
import { alpha } from "@mui/material/styles";
import RestaurantRoundedIcon from "@mui/icons-material/RestaurantRounded";
import FlightTakeoffRoundedIcon from "@mui/icons-material/FlightTakeoffRounded";
import HotelRoundedIcon from "@mui/icons-material/HotelRounded";
import MedicalServicesRoundedIcon from "@mui/icons-material/MedicalServicesRounded";
import BusinessCenterRoundedIcon from "@mui/icons-material/BusinessCenterRounded";
import CodeRoundedIcon from "@mui/icons-material/CodeRounded";
import SchoolRoundedIcon from "@mui/icons-material/SchoolRounded";
import CategoryRoundedIcon from "@mui/icons-material/CategoryRounded";
import { useSettings } from "../context/SettingsContext";
import { CURRENCY_SYMBOLS } from "../utils/constants";
import { formatCurrency } from "../utils/format";

export const CATEGORY_ICONS = {
  Food: RestaurantRoundedIcon, Travel: FlightTakeoffRoundedIcon, Accommodation: HotelRoundedIcon, Medical: MedicalServicesRoundedIcon,
  Office: BusinessCenterRoundedIcon, Software: CodeRoundedIcon, Training: SchoolRoundedIcon, Other: CategoryRoundedIcon,
};

const today = () => new Date().toISOString().slice(0, 10);

export function validateExpense(form) {
  const errors = {};
  if (form.title.trim().length < 2) errors.title = "Enter a title (at least 2 characters)";
  const amount = Number(form.amount);
  if (!form.amount) errors.amount = "Amount is required";
  else if (!(amount > 0)) errors.amount = "Amount must be greater than 0";
  else if (amount > 10_000_000) errors.amount = "Amount is too large";
  if (!form.category) errors.category = "Pick a category";
  if (form.expense_date && form.expense_date > today()) errors.expense_date = "Date cannot be in the future";
  return errors;
}

export default function ExpenseFormFields({ form, setForm, errors = {} }) {
  const { categories, currencies, exchange_rates: rates } = useSettings();
  const rate = rates[form.currency || "INR"] || 1;
  const converted = Number(form.amount) * rate;
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  return (
    <Box sx={{ display: "grid", gap: 2.5 }}>
      <TextField label="Expense title" value={form.title} onChange={set("title")} error={!!errors.title} helperText={errors.title} fullWidth slotProps={{ htmlInput: { maxLength: 150 } }} />
      <Box sx={{ display: "grid", gap: 2.5, gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" } }}>
        <Box sx={{ display: "grid", gridTemplateColumns: "104px 1fr", gap: 1.25, alignItems: "start" }}>
          <TextField select label="Currency" value={form.currency || "INR"} onChange={set("currency")}>
            {currencies.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}
          </TextField>
          <TextField label="Amount" type="number" value={form.amount} onChange={set("amount")} error={!!errors.amount}
            helperText={errors.amount || (form.currency && form.currency !== "INR" && form.amount ? `≈ ${formatCurrency(converted)} at 1 ${form.currency} = ₹${rate}` : " ")}
            slotProps={{ input: { startAdornment: <InputAdornment position="start">{CURRENCY_SYMBOLS[form.currency || "INR"] || ""}</InputAdornment> }, htmlInput: { min: 0, step: "0.01" } }} />
        </Box>
        <TextField label="Expense date" type="date" value={form.expense_date} onChange={set("expense_date")} error={!!errors.expense_date} helperText={errors.expense_date || "When did you spend it?"} slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: today() } }} />
      </Box>
      <Box>
        <Typography variant="subtitle2" sx={{ mb: 1 }} color={errors.category ? "error" : "text.primary"}>Category</Typography>
        <Box sx={{ display: "grid", gap: 1.25, gridTemplateColumns: { xs: "repeat(2, 1fr)", sm: "repeat(4, 1fr)" } }}>
          {categories.map((c) => {
            const Icon = CATEGORY_ICONS[c] || CategoryRoundedIcon;
            const active = form.category === c;
            return (
              <Box key={c} role="radio" aria-checked={active} tabIndex={0} onClick={() => setForm((f) => ({ ...f, category: c }))} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && setForm((f) => ({ ...f, category: c }))}
                sx={{ cursor: "pointer", p: 1.5, borderRadius: 3.5, textAlign: "center", border: "1.5px solid", borderColor: active ? "primary.main" : "divider", bgcolor: (t) => (active ? alpha(t.palette.primary.main, 0.1) : "transparent"), color: active ? "primary.main" : "text.secondary", transition: "all .2s", "&:hover": { borderColor: "primary.main", transform: "translateY(-2px)" }, "&:focus-visible": { outline: "none", boxShadow: (t) => t.custom.ring } }}>
                <Icon sx={{ fontSize: 24 }} />
                <Typography variant="caption" sx={{ display: "block", fontWeight: 700, mt: 0.25 }}>{c}</Typography>
              </Box>
            );
          })}
        </Box>
        {errors.category && <Typography variant="caption" color="error" sx={{ mt: 0.75, display: "block" }}>{errors.category}</Typography>}
      </Box>
      <TextField label="Description (optional)" value={form.description} onChange={set("description")} multiline minRows={3} maxRows={6} fullWidth slotProps={{ htmlInput: { maxLength: 2000 } }} helperText={`${form.description.length}/2000`} />
    </Box>
  );
}

export function EmployeeSelect({ value, onChange, employees, error, helperText }) {
  return (
    <TextField select fullWidth label="Employee" value={value} onChange={(e) => onChange(e.target.value)} error={!!error} helperText={error || helperText || "Expense will be filed on behalf of this employee"}>
      {employees.length === 0 && <MenuItem disabled value="">No employees available</MenuItem>}
      {employees.map((emp) => <MenuItem key={emp.id} value={emp.id}>{emp.name} — {emp.email}</MenuItem>)}
    </TextField>
  );
}

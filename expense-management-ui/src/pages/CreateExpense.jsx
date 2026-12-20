import { useEffect, useState } from "react";
import { Alert, Box, Button, CircularProgress, MenuItem, TextField, Typography } from "@mui/material";
import SendRoundedIcon from "@mui/icons-material/SendRounded";
import SaveAsRoundedIcon from "@mui/icons-material/SaveAsRounded";
import AddCircleRoundedIcon from "@mui/icons-material/AddCircleRounded";
import { useNavigate } from "react-router-dom";
import api from "../api/api";
import ExpenseFormFields, { CATEGORY_ICONS, EmployeeSelect, validateExpense } from "../components/ExpenseFormFields";
import FileDropzone from "../components/FileDropzone";
import PageHeader from "../components/PageHeader";
import PolicyCheckPanel from "../components/PolicyCheckPanel";
import Surface from "../components/Surface";
import { Item, Stagger } from "../components/motion";
import { useAuth } from "../context/AuthContext";
import { useSettings } from "../context/SettingsContext";
import { useToast } from "../context/ToastContext";
import { usePolicyCheck } from "../hooks/usePolicyCheck";
import { getErrorMessage } from "../utils/errors";
import { formatCurrency } from "../utils/format";
import { formatMoney } from "../utils/constants";

export default function CreateExpense() {
  const { role } = useAuth();
  const { exchange_rates: rates } = useSettings();
  const navigate = useNavigate();
  const toast = useToast();
  const onBehalf = role === "ADMIN" || role === "MANAGER";
  const [form, setForm] = useState({ title: "", amount: "", currency: "INR", category: "", expense_date: "", description: "" });
  const [employeeId, setEmployeeId] = useState("");
  const [employees, setEmployees] = useState([]);
  const [reports, setReports] = useState([]);
  const [reportId, setReportId] = useState("");
  const [receipt, setReceipt] = useState(null);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(null); // "submit" | "draft"
  const [error, setError] = useState("");

  useEffect(() => {
    if (onBehalf) api.get("/auth/employees").then((r) => setEmployees(r.data)).catch(() => toast.error("Could not load employees"));
    else api.get("/expense-reports").then((r) => setReports(r.data.filter((x) => x.status === "DRAFT"))).catch(() => {});
  }, [onBehalf]); // eslint-disable-line react-hooks/exhaustive-deps

  const check = usePolicyCheck({ category: form.category, amount: form.amount, currency: form.currency, expenseDate: form.expense_date, employeeId: onBehalf ? employeeId : null, enabled: !onBehalf || Boolean(employeeId) });

  const send = async (asDraft) => {
    const next = validateExpense(form);
    if (!asDraft && !receipt) next.receipt = "A receipt is required to submit";
    if (onBehalf && !employeeId) next.employee = "Select an employee";
    setErrors(next);
    setError("");
    if (Object.keys(next).length) return;

    const body = new FormData();
    body.append("title", form.title.trim());
    body.append("amount", form.amount);
    body.append("currency", form.currency);
    body.append("category", form.category);
    body.append("description", form.description);
    if (form.expense_date) body.append("expense_date", form.expense_date);
    if (onBehalf) body.append("employee_id", employeeId);
    if (asDraft) body.append("save_as_draft", "true");
    if (reportId && asDraft) body.append("report_id", reportId);
    if (receipt) body.append("file", receipt);

    setSubmitting(asDraft ? "draft" : "submit");
    try {
      const { data } = await api.post("/expenses/create-with-receipt", body);
      if (data.status === "REJECTED") toast.error(data.review_comment || "Rejected by policy");
      else if (data.flags?.length) toast.warning(`Submitted with ${data.flags.length} policy flag${data.flags.length > 1 ? "s" : ""} for the approver to review`);
      else toast.success(asDraft ? "Draft saved" : "Expense submitted for approval");
      navigate(`/expense/${data.id}`, { replace: true });
    } catch (err) {
      setError(getErrorMessage(err, "Could not save the expense"));
      setSubmitting(null);
    }
  };

  const Icon = CATEGORY_ICONS[form.category] || AddCircleRoundedIcon;
  const inr = (Number(form.amount) || 0) * (rates[form.currency] || 1);

  return (
    <Stagger sx={{ display: "grid", gap: 3 }}>
      <PageHeader icon={AddCircleRoundedIcon} title="New expense" subtitle="Fill in the details, attach your receipt and submit — or save it as a draft." crumbs={[{ label: "Dashboard", to: "/dashboard" }, { label: "New expense" }]} />
      <Box component="form" onSubmit={(e) => { e.preventDefault(); send(false); }} noValidate sx={{ display: "grid", gap: 3, gridTemplateColumns: { xs: "1fr", lg: "1.6fr 1fr" }, alignItems: "start" }}>
        <Item sx={{ display: "grid", gap: 3 }}>
          <Surface sx={{ p: { xs: 2.5, md: 3.5 }, display: "grid", gap: 2.5 }}>
            {error && <Alert severity="error">{error}</Alert>}
            {onBehalf && <EmployeeSelect value={employeeId} onChange={setEmployeeId} employees={employees} error={errors.employee} />}
            <ExpenseFormFields form={form} setForm={setForm} errors={errors} />
          </Surface>
          <PolicyCheckPanel check={check} />
        </Item>
        <Item sx={{ display: "grid", gap: 3, position: { lg: "sticky" }, top: { lg: 96 } }}>
          <Surface sx={{ p: 3 }}>
            <Typography variant="h6" sx={{ mb: 2, fontSize: "1.05rem" }}>Receipt</Typography>
            <FileDropzone file={receipt} onChange={setReceipt} error={errors.receipt} onReject={(m) => setErrors((x) => ({ ...x, receipt: m }))} />
            {!onBehalf && reports.length > 0 && (
              <TextField select fullWidth size="small" label="Add to expense report (optional)" value={reportId} onChange={(e) => setReportId(e.target.value)} sx={{ mt: 2.5 }} helperText="Only applies when saving as a draft">
                <MenuItem value="">None</MenuItem>
                {reports.map((r) => <MenuItem key={r.id} value={r.id}>{r.title}</MenuItem>)}
              </TextField>
            )}
          </Surface>
          <Surface sx={{ p: 3, background: (t) => t.custom.gradients.hero, color: "#fff", border: 0 }}>
            <Typography variant="overline" sx={{ opacity: 0.8 }}>Summary</Typography>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, my: 1.5 }}>
              <Box sx={{ width: 46, height: 46, borderRadius: 3, display: "grid", placeItems: "center", bgcolor: "rgba(255,255,255,.18)" }}><Icon /></Box>
              <Box sx={{ minWidth: 0 }}>
                <Typography noWrap sx={{ fontWeight: 700 }}>{form.title || "Untitled expense"}</Typography>
                <Typography variant="body2" sx={{ opacity: 0.8 }}>{form.category || "No category"}</Typography>
              </Box>
            </Box>
            <Typography variant="h4">{formatCurrency(inr)}</Typography>
            {form.currency !== "INR" && <Typography variant="body2" sx={{ opacity: 0.8 }}>{formatMoney(form.amount, form.currency)} @ ₹{rates[form.currency]}</Typography>}
            <Button type="submit" fullWidth size="large" disabled={Boolean(submitting)} endIcon={submitting === "submit" ? <CircularProgress size={18} color="inherit" /> : <SendRoundedIcon />} sx={{ mt: 2.5, bgcolor: "#fff", color: "#1E1B4B", "&:hover": { bgcolor: "#EEF2FF" }, "&.Mui-disabled": { bgcolor: "rgba(255,255,255,.5)", color: "#1E1B4B" } }}>
              {submitting === "submit" ? "Submitting…" : "Submit for approval"}
            </Button>
            {!onBehalf && (
              <Button fullWidth variant="outlined" disabled={Boolean(submitting)} onClick={() => send(true)} startIcon={submitting === "draft" ? <CircularProgress size={18} color="inherit" /> : <SaveAsRoundedIcon />} sx={{ mt: 1.25, color: "#fff", borderColor: "rgba(255,255,255,.5)", "&:hover": { borderColor: "#fff", bgcolor: "rgba(255,255,255,.12)" } }}>
                Save as draft
              </Button>
            )}
          </Surface>
        </Item>
      </Box>
    </Stagger>
  );
}

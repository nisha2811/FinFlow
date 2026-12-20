import { useEffect, useState } from "react";
import { Alert, Box, Button, CircularProgress, Skeleton, Typography } from "@mui/material";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import SaveRoundedIcon from "@mui/icons-material/SaveRounded";
import { useNavigate, useParams } from "react-router-dom";
import api from "../api/api";
import ExpenseFormFields, { validateExpense } from "../components/ExpenseFormFields";
import FileDropzone from "../components/FileDropzone";
import PageHeader from "../components/PageHeader";
import Surface from "../components/Surface";
import { Item, Stagger } from "../components/motion";
import { useToast } from "../context/ToastContext";
import { getErrorMessage } from "../utils/errors";

export default function EditExpense() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [form, setForm] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const [existing, setExisting] = useState("");
  const [errors, setErrors] = useState({});
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get(`/expenses/${id}`).then(({ data }) => {
      if (!data.can_edit) { toast.warning("This expense can no longer be edited"); return navigate(`/expense/${id}`, { replace: true }); }
      setExisting(data.receipt_filename || "");
      setForm({ title: data.title, amount: String(data.original_amount), currency: data.currency || "INR", category: data.category, expense_date: data.expense_date || "", description: data.description || "" });
    }).catch((e) => setError(getErrorMessage(e, "Could not load expense")));
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async (e) => {
    e.preventDefault();
    const next = validateExpense(form);
    setErrors(next);
    if (Object.keys(next).length) return;
    setSaving(true);
    try {
      await api.put(`/expenses/${id}`, { title: form.title.trim(), amount: Number(form.amount), currency: form.currency, category: form.category, description: form.description, expense_date: form.expense_date || null });
      if (receipt) { const body = new FormData(); body.append("file", receipt); await api.post(`/expenses/${id}/receipt`, body); }
      toast.success("Expense updated");
      navigate(`/expense/${id}`, { replace: true });
    } catch (err) { setError(getErrorMessage(err, "Could not save changes")); setSaving(false); }
  };

  if (error && !form) return <Alert severity="error">{error}</Alert>;
  if (!form) return <Surface sx={{ p: 4 }}><Skeleton width="40%" height={36} /><Skeleton variant="rounded" height={320} sx={{ mt: 2 }} /></Surface>;

  return (
    <Stagger sx={{ display: "grid", gap: 3 }}>
      <PageHeader icon={EditRoundedIcon} title="Edit expense" subtitle="Edits are possible until the expense is approved or rejected." crumbs={[{ label: "Expenses", to: "/expenses" }, { label: "Edit" }]} />
      <Box component="form" onSubmit={save} noValidate sx={{ display: "grid", gap: 3, gridTemplateColumns: { xs: "1fr", lg: "1.6fr 1fr" }, alignItems: "start" }}>
        <Item><Surface sx={{ p: { xs: 2.5, md: 3.5 }, display: "grid", gap: 2.5 }}>{error && <Alert severity="error">{error}</Alert>}<ExpenseFormFields form={form} setForm={setForm} errors={errors} /></Surface></Item>
        <Item sx={{ display: "grid", gap: 3 }}>
          <Surface sx={{ p: 3 }}>
            <Typography variant="h6" sx={{ mb: 0.5, fontSize: "1.05rem" }}>Replace receipt</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{existing ? `Current: ${existing}` : "No receipt on file"} — leave empty to keep it.</Typography>
            <FileDropzone file={receipt} onChange={setReceipt} onReject={(m) => toast.error(m)} />
          </Surface>
          <Box sx={{ display: "flex", gap: 1.5 }}>
            <Button fullWidth variant="outlined" color="inherit" onClick={() => navigate(-1)} disabled={saving}>Cancel</Button>
            <Button fullWidth type="submit" variant="contained" disabled={saving} startIcon={saving ? <CircularProgress size={18} color="inherit" /> : <SaveRoundedIcon />}>{saving ? "Saving…" : "Save changes"}</Button>
          </Box>
        </Item>
      </Box>
    </Stagger>
  );
}

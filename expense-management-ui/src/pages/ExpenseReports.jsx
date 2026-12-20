import { useCallback, useEffect, useState } from "react";
import { Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, TextField, Typography } from "@mui/material";
import FolderCopyRoundedIcon from "@mui/icons-material/FolderCopyRounded";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import LuggageRoundedIcon from "@mui/icons-material/LuggageRounded";
import { useNavigate } from "react-router-dom";
import api from "../api/api";
import EmptyState from "../components/EmptyState";
import PageHeader from "../components/PageHeader";
import { RowsSkeleton } from "../components/Skeletons";
import Surface from "../components/Surface";
import { Item, Stagger } from "../components/motion";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { getErrorMessage } from "../utils/errors";
import { formatCurrencyWhole, formatDate } from "../utils/format";

export default function ExpenseReports() {
  const { role } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [reports, setReports] = useState(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ title: "", description: "" });
  const [saving, setSaving] = useState(false);
  const employee = role === "EMPLOYEE";

  const load = useCallback(() => api.get("/expense-reports").then((r) => { setReports(r.data); setError(""); }).catch((e) => setError(getErrorMessage(e))), []);
  useEffect(() => { load(); }, [load]);

  const create = async () => {
    setSaving(true);
    try {
      const { data } = await api.post("/expense-reports", { title: form.title.trim(), description: form.description.trim() || null });
      toast.success("Report created");
      navigate(`/expense-reports/${data.id}`);
    } catch (e) { toast.error(getErrorMessage(e)); setSaving(false); }
  };

  return (
    <Stagger sx={{ display: "grid", gap: 3 }}>
      <PageHeader icon={FolderCopyRoundedIcon} title="Expense reports" subtitle={employee ? "Group expenses from a trip or project and submit them together." : "Reports submitted by your people."}
        actions={employee && <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => { setForm({ title: "", description: "" }); setOpen(true); }}>New report</Button>} />
      {error && <Alert severity="error">{error}</Alert>}
      {!reports ? <Surface><RowsSkeleton rows={3} /></Surface> : reports.length === 0 ? (
        <Surface><EmptyState icon={LuggageRoundedIcon} title="No expense reports yet" description={employee ? "Create a report like “Mumbai client visit”, add your drafts to it, then submit them in one go." : "Submitted reports will appear here."} action={employee && <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => setOpen(true)}>Create report</Button>} /></Surface>
      ) : (
        <Box sx={{ display: "grid", gap: 2.5, gridTemplateColumns: { xs: "1fr", md: "1fr 1fr", xl: "repeat(3, 1fr)" } }}>
          {reports.map((r) => (
            <Item key={r.id}>
              <Surface interactive onClick={() => navigate(`/expense-reports/${r.id}`)} sx={{ p: 3 }}>
                <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1, alignItems: "flex-start" }}>
                  <Typography sx={{ fontWeight: 700 }} noWrap>{r.title}</Typography>
                  <Chip size="small" color={r.status === "DRAFT" ? "default" : "primary"} label={r.status === "DRAFT" ? "Draft" : "Submitted"} />
                </Box>
                {!employee && <Typography variant="body2" color="text.secondary">{r.owner_name}</Typography>}
                <Typography variant="h5" sx={{ mt: 1.5 }}>{formatCurrencyWhole(r.total)}</Typography>
                <Typography variant="caption" color="text.secondary">{r.count} expense{r.count === 1 ? "" : "s"} · {formatDate(r.submitted_at || r.created_at)}</Typography>
              </Surface>
            </Item>
          ))}
        </Box>
      )}
      <Dialog open={open} onClose={() => !saving && setOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>New expense report</DialogTitle>
        <DialogContent sx={{ display: "grid", gap: 2.25, pt: "12px !important" }}>
          <TextField autoFocus label="Title" placeholder="e.g. Mumbai client visit" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <TextField label="Description (optional)" multiline minRows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        </DialogContent>
        <DialogActions sx={{ p: 3, pt: 1 }}><Button color="inherit" onClick={() => setOpen(false)} disabled={saving}>Cancel</Button><Button variant="contained" onClick={create} disabled={saving || form.title.trim().length < 2}>Create</Button></DialogActions>
      </Dialog>
    </Stagger>
  );
}

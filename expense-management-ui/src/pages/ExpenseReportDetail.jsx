import { useCallback, useEffect, useState } from "react";
import { Alert, Box, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, List, ListItem, ListItemButton, ListItemIcon, ListItemText, Skeleton, Typography } from "@mui/material";
import FolderCopyRoundedIcon from "@mui/icons-material/FolderCopyRounded";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import SendRoundedIcon from "@mui/icons-material/SendRounded";
import DownloadRoundedIcon from "@mui/icons-material/DownloadRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import LinkOffRoundedIcon from "@mui/icons-material/LinkOffRounded";
import { useNavigate, useParams } from "react-router-dom";
import api from "../api/api";
import { StatusChip } from "../components/Chips";
import ConfirmDialog from "../components/ConfirmDialog";
import EmptyState from "../components/EmptyState";
import PageHeader from "../components/PageHeader";
import StatCard from "../components/StatCard";
import Surface from "../components/Surface";
import { Item, Stagger } from "../components/motion";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { getErrorMessage } from "../utils/errors";
import { formatCurrency, formatDate } from "../utils/format";
import { saveBlob } from "../utils/download";
import PaymentsRoundedIcon from "@mui/icons-material/PaymentsRounded";
import ReceiptLongRoundedIcon from "@mui/icons-material/ReceiptLongRounded";
import LuggageRoundedIcon from "@mui/icons-material/LuggageRounded";

export default function ExpenseReportDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [report, setReport] = useState(null);
  const [error, setError] = useState("");
  const [picker, setPicker] = useState(null); // available drafts
  const [chosen, setChosen] = useState([]);
  const [dialog, setDialog] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => api.get(`/expense-reports/${id}`).then((r) => setReport(r.data)).catch((e) => setError(getErrorMessage(e, "Report not found"))), [id]);
  useEffect(() => { load(); }, [load]);

  if (error) return <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => navigate("/expense-reports")}>Back</Button>}>{error}</Alert>;
  if (!report) return <Skeleton variant="rounded" height={360} sx={{ borderRadius: 5 }} />;

  const owner = report.owner_id === user.id;
  const editable = owner && report.status === "DRAFT";

  const act = async (fn, msg, after) => {
    setBusy(true);
    try { const res = await fn(); toast.success(msg || res.data.message); setDialog(null); after ? after() : load(); }
    catch (e) { toast.error(getErrorMessage(e)); }
    finally { setBusy(false); }
  };

  const openPicker = async () => {
    const { data } = await api.get("/expenses", { params: { status: "DRAFT", limit: 100 } });
    setPicker(data.data.filter((e) => !e.report_id));
    setChosen([]);
  };

  const exportXlsx = async () => {
    try { saveBlob((await api.get(`/expense-reports/${id}/export`, { responseType: "blob" })).data, `${report.title}.xlsx`); }
    catch (e) { toast.error(getErrorMessage(e, "Export failed")); }
  };

  return (
    <Stagger sx={{ display: "grid", gap: 3 }}>
      <PageHeader icon={FolderCopyRoundedIcon} title={report.title} subtitle={report.description || (owner ? "Your expense report" : `Submitted by ${report.owner_name}`)}
        crumbs={[{ label: "Expense reports", to: "/expense-reports" }, { label: "Report" }]}
        actions={<>
          <Button variant="outlined" startIcon={<DownloadRoundedIcon />} onClick={exportXlsx}>Export</Button>
          {editable && <Button variant="outlined" startIcon={<AddRoundedIcon />} onClick={openPicker}>Add drafts</Button>}
          {editable && <Button variant="outlined" color="error" startIcon={<DeleteOutlineRoundedIcon />} onClick={() => setDialog("delete")}>Delete</Button>}
          {editable && <Button variant="contained" startIcon={<SendRoundedIcon />} disabled={report.count === 0} onClick={() => act(() => api.post(`/expense-reports/${id}/submit`))}>Submit report</Button>}
        </>} />
      <Box sx={{ display: "grid", gap: 2.5, gridTemplateColumns: { xs: "1fr 1fr", lg: "repeat(3, 1fr)" } }}>
        <StatCard label="Total" value={report.total} currency icon={PaymentsRoundedIcon} accent="brand" />
        <StatCard label="Expenses" value={report.count} icon={ReceiptLongRoundedIcon} accent="cyan" />
        <StatCard label="Status" value={report.status === "DRAFT" ? "Draft" : "Submitted"} icon={LuggageRoundedIcon} accent="indigo" hint={report.submitted_at ? formatDate(report.submitted_at) : "Not submitted yet"} />
      </Box>
      <Item>
        <Surface>
          {report.expenses.length === 0 ? (
            <EmptyState icon={ReceiptLongRoundedIcon} title="No expenses in this report" description={editable ? "Add draft expenses (with receipts) and submit them together." : ""} action={editable && <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={openPicker}>Add drafts</Button>} />
          ) : report.expenses.map((e) => (
            <Box key={e.id} onClick={() => navigate(`/expense/${e.id}`)} sx={{ display: "flex", alignItems: "center", gap: 2, p: 2, borderBottom: 1, borderColor: "divider", cursor: "pointer", "&:hover": { bgcolor: "action.hover" }, "&:last-child": { borderBottom: 0 } }}>
              <Box sx={{ flex: 1, minWidth: 0 }}><Typography noWrap sx={{ fontWeight: 600 }}>{e.title}</Typography><Typography variant="caption" color="text.secondary">{e.category} · {e.has_receipt ? "receipt attached" : "no receipt"}{!owner && e.employee_name ? ` · ${e.employee_name}` : ""}</Typography></Box>
              <Typography sx={{ fontWeight: 700 }}>{formatCurrency(e.amount)}</Typography>
              <StatusChip status={e.status} awaiting={e.awaiting} />
              {editable && <IconButton size="small" aria-label="Remove from report" onClick={(ev) => { ev.stopPropagation(); act(() => api.delete(`/expense-reports/${id}/expenses/${e.id}`), "Removed from report"); }}><LinkOffRoundedIcon fontSize="small" /></IconButton>}
            </Box>
          ))}
        </Surface>
      </Item>

      <Dialog open={Boolean(picker)} onClose={() => setPicker(null)} fullWidth maxWidth="sm">
        <DialogTitle>Add draft expenses</DialogTitle>
        <DialogContent>
          {picker?.length === 0 ? <Typography color="text.secondary">You have no unassigned drafts. Save an expense as a draft first.</Typography> : (
            <List>{picker?.map((e) => (
              <ListItem key={e.id} disablePadding><ListItemButton onClick={() => setChosen((c) => (c.includes(e.id) ? c.filter((x) => x !== e.id) : [...c, e.id]))}>
                <ListItemIcon><Checkbox edge="start" checked={chosen.includes(e.id)} tabIndex={-1} disableRipple /></ListItemIcon>
                <ListItemText primary={e.title} secondary={`${e.category} · ${formatCurrency(e.amount)}`} />
              </ListItemButton></ListItem>
            ))}</List>
          )}
        </DialogContent>
        <DialogActions sx={{ p: 3, pt: 1 }}><Button color="inherit" onClick={() => setPicker(null)}>Cancel</Button><Button variant="contained" disabled={!chosen.length || busy} onClick={() => act(() => api.post(`/expense-reports/${id}/expenses`, { expense_ids: chosen }), `${chosen.length} added`, () => { setPicker(null); load(); })}>Add {chosen.length || ""}</Button></DialogActions>
      </Dialog>
      <ConfirmDialog open={dialog === "delete"} tone="error" loading={busy} title="Delete this report?" message="Its expenses stay as drafts." confirmLabel="Delete" onClose={() => setDialog(null)} onConfirm={() => act(() => api.delete(`/expense-reports/${id}`), "Report deleted", () => navigate("/expense-reports", { replace: true }))} />
    </Stagger>
  );
}

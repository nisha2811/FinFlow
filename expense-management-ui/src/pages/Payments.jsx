import { useState } from "react";
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Tab, Tabs, TextField, Typography } from "@mui/material";
import PaymentsRoundedIcon from "@mui/icons-material/PaymentsRounded";
import DownloadRoundedIcon from "@mui/icons-material/DownloadRounded";
import HourglassTopRoundedIcon from "@mui/icons-material/HourglassTopRounded";
import TaskAltRoundedIcon from "@mui/icons-material/TaskAltRounded";
import { useEffect } from "react";
import api from "../api/api";
import EmptyState from "../components/EmptyState";
import ExpenseFilterBar from "../components/ExpenseFilterBar";
import ExpenseList from "../components/ExpenseList";
import PageHeader from "../components/PageHeader";
import StatCard from "../components/StatCard";
import Surface from "../components/Surface";
import { Item, Stagger } from "../components/motion";
import { useToast } from "../context/ToastContext";
import { useExpenses } from "../hooks/useExpenses";
import { getErrorMessage } from "../utils/errors";
import { formatCurrency } from "../utils/format";
import { saveBlob } from "../utils/download";

export default function Payments() {
  const toast = useToast();
  const list = useExpenses({ status: "APPROVED" });
  const [summary, setSummary] = useState(null);
  const [selected, setSelected] = useState([]);
  const [dialog, setDialog] = useState(null); // array of ids
  const [pay, setPay] = useState({ reference: "", date: "" });
  const [busy, setBusy] = useState(false);

  const loadSummary = () => api.get("/payments/summary").then((r) => setSummary(r.data)).catch(() => {});
  useEffect(() => { loadSummary(); }, []);
  useEffect(() => { setSelected([]); }, [list.filters.status, list.filters.page]);

  const selectedTotal = list.data.filter((e) => selected.includes(e.id)).reduce((s, e) => s + e.amount, 0);

  const confirm = async () => {
    setBusy(true);
    try {
      const { data } = await api.post("/payments/mark-paid", { expense_ids: dialog, reference: pay.reference.trim(), paid_on: pay.date || null });
      data.failed.length ? toast.warning(`${data.succeeded.length} paid, ${data.failed.length} skipped`) : toast.success(data.message);
      setDialog(null); setSelected([]); setPay({ reference: "", date: "" });
      list.reload(); loadSummary();
    } catch (e) { toast.error(getErrorMessage(e, "Payment failed")); }
    finally { setBusy(false); }
  };

  const exportPayroll = async (format) => {
    try {
      const res = await api.get("/payments/payroll/export", { params: { format }, responseType: "blob" });
      saveBlob(res.data, `payroll-batch.${format === "excel" ? "xlsx" : "csv"}`);
      toast.success("Payroll batch downloaded");
    } catch (e) { toast.error(getErrorMessage(e, "Export failed")); }
  };

  const toggleSort = (field) => list.update({ sort_by: field, order: list.filters.sort_by === field && list.filters.order === "desc" ? "asc" : "desc" });

  return (
    <Stagger sx={{ display: "grid", gap: 3 }}>
      <PageHeader icon={PaymentsRoundedIcon} title="Reimbursements" subtitle="Pay approved claims and track what has been reimbursed."
        actions={<><Button variant="outlined" startIcon={<DownloadRoundedIcon />} onClick={() => exportPayroll("excel")}>Payroll batch (Excel)</Button><Button variant="outlined" startIcon={<DownloadRoundedIcon />} onClick={() => exportPayroll("csv")}>CSV</Button></>} />
      <Box sx={{ display: "grid", gap: 2.5, gridTemplateColumns: { xs: "1fr 1fr", lg: "repeat(4, 1fr)" } }}>
        <StatCard label="Awaiting payment" value={summary?.unpaid_amount ?? 0} currency icon={HourglassTopRoundedIcon} accent="amber" hint={`${summary?.unpaid_count ?? 0} approved claims`} />
        <StatCard label="Paid this month" value={summary?.paid_this_month_amount ?? 0} currency icon={TaskAltRoundedIcon} accent="emerald" hint={`${summary?.paid_this_month_count ?? 0} claims`} />
      </Box>
      {list.error && <Alert severity="error">{list.error}</Alert>}
      <Item>
        <Surface sx={{ px: 2, pt: 0.5, pb: 2 }}>
          <Tabs value={list.filters.status} onChange={(_, v) => list.update({ status: v })} sx={{ mb: 2 }}>
            <Tab value="APPROVED" label={`Awaiting payment${list.summary ? ` (${list.summary.by_status.APPROVED})` : ""}`} /><Tab value="PAID" label="Paid" />
          </Tabs>
          <ExpenseFilterBar {...list} showStatus={false} />
        </Surface>
      </Item>
      {selected.length > 0 && (
        <Surface sx={{ p: 1.75, display: "flex", alignItems: "center", gap: 2, flexWrap: "wrap", borderColor: "primary.main" }}>
          <Typography sx={{ fontWeight: 700, flex: 1 }}>{selected.length} selected · {formatCurrency(selectedTotal)}</Typography>
          <Button size="small" color="inherit" onClick={() => setSelected([])}>Clear</Button>
          <Button variant="contained" color="success" size="small" startIcon={<PaymentsRoundedIcon />} onClick={() => setDialog(selected)}>Mark as paid</Button>
        </Surface>
      )}
      <Item>
        <ExpenseList rows={list.data} loading={list.loading} page={list.filters.page} pages={list.pages} total={list.total} onPage={(page) => list.update({ page })}
          sortBy={list.filters.sort_by} order={list.filters.order} onSort={toggleSort} showEmployee selectable selected={selected} onSelect={setSelected} onPay={(e) => setDialog([e.id])}
          empty={<EmptyState icon={TaskAltRoundedIcon} title={list.filters.status === "APPROVED" ? "Nothing to pay" : "No payments yet"} description={list.filters.status === "APPROVED" ? "Approved claims will appear here for reimbursement." : "Paid claims will be listed here."} />} />
      </Item>
      <Dialog open={Boolean(dialog)} onClose={() => !busy && setDialog(null)} fullWidth maxWidth="xs">
        <DialogTitle>Mark {dialog?.length} claim{dialog?.length === 1 ? "" : "s"} as paid</DialogTitle>
        <DialogContent sx={{ display: "grid", gap: 2, pt: "12px !important" }}>
          <TextField autoFocus label="Payment reference (batch / UTR)" value={pay.reference} onChange={(e) => setPay({ ...pay, reference: e.target.value })} />
          <TextField type="date" label="Paid on" value={pay.date} onChange={(e) => setPay({ ...pay, date: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} helperText="Leave empty for today" />
        </DialogContent>
        <DialogActions sx={{ p: 3, pt: 1 }}><Button color="inherit" onClick={() => setDialog(null)} disabled={busy}>Cancel</Button><Button variant="contained" color="success" onClick={confirm} disabled={busy || pay.reference.trim().length < 2}>{busy ? "Saving…" : "Confirm"}</Button></DialogActions>
      </Dialog>
    </Stagger>
  );
}

import { useEffect, useState } from "react";
import { Alert, Box, Button, Chip, Tab, Tabs, Typography } from "@mui/material";
import FactCheckRoundedIcon from "@mui/icons-material/FactCheckRounded";
import DownloadRoundedIcon from "@mui/icons-material/DownloadRounded";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import TaskAltRoundedIcon from "@mui/icons-material/TaskAltRounded";
import { AnimatePresence, motion } from "framer-motion";
import api from "../api/api";
import ConfirmDialog from "../components/ConfirmDialog";
import EmptyState from "../components/EmptyState";
import ExpenseFilterBar from "../components/ExpenseFilterBar";
import ExpenseList from "../components/ExpenseList";
import PageHeader from "../components/PageHeader";
import Surface from "../components/Surface";
import { Item, Stagger } from "../components/motion";
import { useToast } from "../context/ToastContext";
import { useExpenses } from "../hooks/useExpenses";
import { useUrlFilters } from "../hooks/useUrlFilters";
import { getErrorMessage } from "../utils/errors";
import { formatCurrencyWhole } from "../utils/format";
import { saveBlob } from "../utils/download";

const TABS = [
  { value: "PENDING", label: "Pending" },
  { value: "NEEDS_INFO", label: "Needs info" },
  { value: "APPROVED", label: "Approved" },
  { value: "PAID", label: "Paid" },
  { value: "REJECTED", label: "Rejected" },
  { value: "", label: "All" },
];

export default function Approvals() {
  const toast = useToast();
  const list = useExpenses(useUrlFilters({ status: "PENDING" }));
  const [selected, setSelected] = useState([]);
  const [dialog, setDialog] = useState(null); // { ids, action }
  const [busy, setBusy] = useState(false);

  useEffect(() => { setSelected([]); }, [list.filters.status, list.filters.page]);

  const counts = list.summary?.by_status;
  const count = (value) => (counts ? (value ? counts[value] : counts.PENDING + counts.NEEDS_INFO + counts.APPROVED + counts.PAID + counts.REJECTED) : null);

  const decide = async (comment) => {
    const { ids, action } = dialog;
    setBusy(true);
    try {
      if (ids.length === 1) {
        const { data } = await api.post(`/approvals/${ids[0]}/${action}`, { comment: comment || null });
        toast.success(data.message);
      } else {
        const { data } = await api.post("/approvals/bulk", { expense_ids: ids, action, comment: comment || null });
        data.failed.length ? toast.warning(`${data.succeeded.length} done, ${data.failed.length} skipped`) : toast.success(data.message);
      }
      setDialog(null);
      setSelected([]);
      list.reload();
    } catch (e) { toast.error(getErrorMessage(e, "Action failed")); }
    finally { setBusy(false); }
  };

  const exportAs = async (kind) => {
    try {
      const res = await api.get(`/expenses/export/${kind}`, { responseType: "blob", params: list.exportParams });
      saveBlob(res.data, `expenses.${kind === "excel" ? "xlsx" : "csv"}`);
      toast.success("Export downloaded");
    } catch (e) { toast.error(getErrorMessage(e, "Export failed")); }
  };

  const toggleSort = (field) => list.update({ sort_by: field, order: list.filters.sort_by === field && list.filters.order === "desc" ? "asc" : "desc" });
  const bulk = dialog?.ids.length > 1;

  return (
    <Stagger sx={{ display: "grid", gap: 3 }}>
      <PageHeader
        icon={FactCheckRoundedIcon} title="Approvals" subtitle="Review, approve or reject expense requests."
        actions={<><Button variant="outlined" startIcon={<DownloadRoundedIcon />} onClick={() => exportAs("excel")}>Excel</Button><Button variant="outlined" startIcon={<DownloadRoundedIcon />} onClick={() => exportAs("csv")}>CSV</Button></>}
      />
      {list.error && <Alert severity="error">{list.error}</Alert>}
      <Item>
        <Surface sx={{ px: 2, pt: 0.5, pb: 2 }}>
          <Tabs value={list.filters.status} onChange={(_, v) => list.update({ status: v })} variant="scrollable" scrollButtons="auto" sx={{ mb: 2 }}>
            {TABS.map((t) => (
              <Tab key={t.label} value={t.value} label={<Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>{t.label}{count(t.value) != null && <Chip size="small" label={count(t.value)} color={t.value === "PENDING" && count("PENDING") ? "warning" : "default"} sx={{ height: 20, fontSize: 11 }} />}</Box>} />
            ))}
          </Tabs>
          <ExpenseFilterBar {...list} showStatus={false} />
        </Surface>
      </Item>

      <AnimatePresence>
        {selected.length > 0 && (
          <motion.div initial={{ opacity: 0, y: -12, height: 0 }} animate={{ opacity: 1, y: 0, height: "auto" }} exit={{ opacity: 0, y: -12, height: 0 }}>
            <Surface sx={{ p: 1.75, display: "flex", alignItems: "center", gap: 2, flexWrap: "wrap", borderColor: "primary.main" }}>
              <Typography sx={{ fontWeight: 700, flex: 1 }}>{selected.length} selected</Typography>
              <Button size="small" color="inherit" onClick={() => setSelected([])}>Clear</Button>
              <Button variant="contained" size="small" startIcon={<CheckRoundedIcon />} onClick={() => setDialog({ ids: selected, action: "approve" })}>Approve</Button>
              <Button variant="contained" color="error" size="small" startIcon={<CloseRoundedIcon />} onClick={() => setDialog({ ids: selected, action: "reject" })}>Reject</Button>
            </Surface>
          </motion.div>
        )}
      </AnimatePresence>

      <Item>
        <ExpenseList
          rows={list.data} loading={list.loading} page={list.filters.page} pages={list.pages} total={list.total} onPage={(page) => list.update({ page })}
          sortBy={list.filters.sort_by} order={list.filters.order} onSort={toggleSort} showEmployee
          selectable selected={selected} onSelect={setSelected}
          onApprove={(e) => setDialog({ ids: [e.id], action: "approve" })} onReject={(e) => setDialog({ ids: [e.id], action: "reject" })}
          empty={<EmptyState icon={TaskAltRoundedIcon} title={list.filters.status === "PENDING" ? "You're all caught up" : "Nothing to show"} description={list.filters.status === "PENDING" ? "There are no expenses waiting for your decision." : "No expenses match these filters."} />}
        />
      </Item>
      {list.summary && list.filters.status === "PENDING" && list.summary.by_status.PENDING > 0 && (
        <Typography variant="caption" color="text.secondary" sx={{ textAlign: "center" }}>{formatCurrencyWhole(list.summary.amount_by_status.PENDING)} awaiting decision</Typography>
      )}

      <ConfirmDialog
        open={Boolean(dialog)} loading={busy} onClose={() => setDialog(null)} onConfirm={decide}
        tone={dialog?.action === "reject" ? "error" : "primary"}
        title={dialog?.action === "reject" ? (bulk ? `Reject ${dialog?.ids.length} expenses?` : "Reject this expense?") : (bulk ? `Approve ${dialog?.ids.length} expenses?` : "Approve this expense?")}
        message={dialog?.action === "reject" ? "The employee will be notified with your reason." : "The employee will be notified of the approval."}
        confirmLabel={dialog?.action === "reject" ? "Reject" : "Approve"}
        reasonLabel={dialog?.action === "reject" ? "Reason for rejection" : "Comment (optional)"} reasonRequired={dialog?.action === "reject"}
      />
    </Stagger>
  );
}

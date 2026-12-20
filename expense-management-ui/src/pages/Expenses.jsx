import { useState } from "react";
import { Alert, Box, Button } from "@mui/material";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import ReceiptLongRoundedIcon from "@mui/icons-material/ReceiptLongRounded";
import { useNavigate } from "react-router-dom";
import api from "../api/api";
import ConfirmDialog from "../components/ConfirmDialog";
import EmptyState from "../components/EmptyState";
import ExpenseFilterBar from "../components/ExpenseFilterBar";
import ExpenseList from "../components/ExpenseList";
import PageHeader from "../components/PageHeader";
import Surface from "../components/Surface";
import { Item, Stagger } from "../components/motion";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { useExpenses } from "../hooks/useExpenses";
import { useUrlFilters } from "../hooks/useUrlFilters";
import { getErrorMessage } from "../utils/errors";
import { formatCurrencyWhole } from "../utils/format";

export default function Expenses() {
  const navigate = useNavigate();
  const toast = useToast();
  const { role } = useAuth();
  const list = useExpenses(useUrlFilters());
  const [target, setTarget] = useState(null);
  const [busy, setBusy] = useState(false);

  const remove = async () => {
    setBusy(true);
    try {
      await api.delete(`/expenses/${target.id}`);
      toast.success("Moved to trash");
      setTarget(null);
      list.reload();
    } catch (e) { toast.error(getErrorMessage(e, "Could not delete expense")); }
    finally { setBusy(false); }
  };

  const toggleSort = (field) => list.update({ sort_by: field, order: list.filters.sort_by === field && list.filters.order === "desc" ? "asc" : "desc" });
  const s = list.summary;

  return (
    <Stagger sx={{ display: "grid", gap: 3 }}>
      <PageHeader
        icon={ReceiptLongRoundedIcon}
        title={role === "EMPLOYEE" ? "My expenses" : "All expenses"}
        subtitle={s ? `${s.count} expense${s.count === 1 ? "" : "s"} · ${formatCurrencyWhole(s.total_amount)} total` : "Everything you've submitted"}
        actions={<Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => navigate("/create-expense")}>New expense</Button>}
      />
      {list.error && <Alert severity="error" action={<Button color="inherit" size="small" onClick={list.reload}>Retry</Button>}>{list.error}</Alert>}
      <Item><Surface sx={{ p: 2 }}><ExpenseFilterBar {...list} showStatus placeholder="Search by title or category…" /></Surface></Item>
      <Item>
        <ExpenseList
          rows={list.data} loading={list.loading} page={list.filters.page} pages={list.pages} total={list.total} onPage={(page) => list.update({ page })}
          sortBy={list.filters.sort_by} order={list.filters.order} onSort={toggleSort} showEmployee={role !== "EMPLOYEE"}
          onEdit={(e) => navigate(`/expense/edit/${e.id}`)} onDelete={setTarget}
          empty={<EmptyState icon={ReceiptLongRoundedIcon} title="No expenses yet" description="Submit your first expense and it will show up here." action={<Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => navigate("/create-expense")}>Create expense</Button>} />}
        />
      </Item>
      <ConfirmDialog open={Boolean(target)} tone="error" title="Move this expense to trash?" message={target ? `"${target.title}" will be moved to trash. An administrator can restore it until the retention period ends.` : ""} confirmLabel="Move to trash" loading={busy} onClose={() => setTarget(null)} onConfirm={remove} />
    </Stagger>
  );
}

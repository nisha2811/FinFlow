import { useCallback, useEffect, useState } from "react";
import { Alert, Box, Button, Typography } from "@mui/material";
import DeleteSweepRoundedIcon from "@mui/icons-material/DeleteSweepRounded";
import RestoreFromTrashRoundedIcon from "@mui/icons-material/RestoreFromTrashRounded";
import DeleteForeverRoundedIcon from "@mui/icons-material/DeleteForeverRounded";
import api from "../api/api";
import { StatusChip } from "../components/Chips";
import ConfirmDialog from "../components/ConfirmDialog";
import EmptyState from "../components/EmptyState";
import PageHeader from "../components/PageHeader";
import { RowsSkeleton } from "../components/Skeletons";
import Surface from "../components/Surface";
import { Item, Stagger } from "../components/motion";
import { useToast } from "../context/ToastContext";
import { getErrorMessage } from "../utils/errors";
import { formatCurrency, timeAgo } from "../utils/format";

export default function Trash() {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [purge, setPurge] = useState(null);

  const load = useCallback(() => api.get("/expenses/trash").then((r) => { setData(r.data); setError(""); }).catch((e) => setError(getErrorMessage(e))), []);
  useEffect(() => { load(); }, [load]);

  const restore = async (e) => {
    try { await api.post(`/expenses/${e.id}/restore`); toast.success("Expense restored"); load(); } catch (err) { toast.error(getErrorMessage(err)); }
  };
  const remove = async () => {
    try { await api.delete(`/expenses/${purge.id}/purge`); toast.success("Permanently deleted"); setPurge(null); load(); } catch (err) { toast.error(getErrorMessage(err)); }
  };

  return (
    <Stagger sx={{ display: "grid", gap: 3 }}>
      <PageHeader icon={DeleteSweepRoundedIcon} title="Trash" subtitle={data ? `Deleted expenses are kept for ${data.retention_days} days, then erased automatically.` : "Deleted expenses"} />
      {error && <Alert severity="error">{error}</Alert>}
      <Item>
        <Surface>
          {!data ? <RowsSkeleton rows={4} /> : data.data.length === 0 ? <EmptyState icon={DeleteSweepRoundedIcon} title="Trash is empty" description="Deleted expenses will appear here until the retention period ends." /> : data.data.map((e) => (
            <Box key={e.id} sx={{ display: "flex", alignItems: "center", gap: 2, p: 2, borderBottom: 1, borderColor: "divider", flexWrap: "wrap", "&:last-child": { borderBottom: 0 } }}>
              <Box sx={{ flex: 1, minWidth: 200 }}>
                <Typography sx={{ fontWeight: 600 }}>{e.title}</Typography>
                <Typography variant="caption" color="text.secondary">{e.employee_name} · deleted {timeAgo(e.deleted_at)}</Typography>
              </Box>
              <Typography sx={{ fontWeight: 700 }}>{formatCurrency(e.amount)}</Typography>
              <StatusChip status={e.status} />
              <Button size="small" startIcon={<RestoreFromTrashRoundedIcon />} onClick={() => restore(e)}>Restore</Button>
              <Button size="small" color="error" startIcon={<DeleteForeverRoundedIcon />} onClick={() => setPurge(e)}>Delete forever</Button>
            </Box>
          ))}
        </Surface>
      </Item>
      <ConfirmDialog open={Boolean(purge)} tone="error" title="Delete permanently?" message="The expense, its receipt and discussion will be erased. This can't be undone." confirmLabel="Delete forever" onClose={() => setPurge(null)} onConfirm={remove} />
    </Stagger>
  );
}

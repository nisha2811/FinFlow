import { Box, Checkbox, IconButton, Pagination, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TableSortLabel, Tooltip, Typography } from "@mui/material";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import VisibilityRoundedIcon from "@mui/icons-material/VisibilityRounded";
import AttachFileRoundedIcon from "@mui/icons-material/AttachFileRounded";
import ReceiptLongRoundedIcon from "@mui/icons-material/ReceiptLongRounded";
import PaymentsRoundedIcon from "@mui/icons-material/PaymentsRounded";
import { AnimatePresence, motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import Surface from "./Surface";
import EmptyState from "./EmptyState";
import { RowsSkeleton } from "./Skeletons";
import { StatusChip, UserAvatar } from "./Chips";
import { FlagBadge } from "./FlagList";
import { formatMoney } from "../utils/constants";
import { formatCurrency, formatDate } from "../utils/format";

/**
 * Responsive list: a table on desktop, stacked cards on phones.
 * Optional capabilities are enabled by passing the matching handlers.
 */
export default function ExpenseList({
  rows, loading, page, pages, total, onPage, sortBy, order, onSort, showEmployee = false,
  selectable = false, selected = [], onSelect, onApprove, onReject, onEdit, onDelete, onPay, empty,
}) {
  const navigate = useNavigate();
  const pendingIds = rows.filter((r) => r.can_review || (onPay && r.can_pay)).map((r) => r.id);
  const selectableRow = (e) => e.can_review || (onPay && e.can_pay);
  const allSelected = pendingIds.length > 0 && pendingIds.every((id) => selected.includes(id));
  const toggleAll = () => onSelect(allSelected ? selected.filter((id) => !pendingIds.includes(id)) : [...new Set([...selected, ...pendingIds])]);
  const toggle = (id) => onSelect(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);

  const actions = (e) => (
    <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 0.25 }} onClick={(ev) => ev.stopPropagation()}>
      <Tooltip title="View details"><IconButton size="small" onClick={() => navigate(`/expense/${e.id}`)}><VisibilityRoundedIcon fontSize="small" /></IconButton></Tooltip>
      {onPay && e.can_pay && <Tooltip title="Mark as paid"><IconButton size="small" color="success" onClick={() => onPay(e)}><PaymentsRoundedIcon fontSize="small" /></IconButton></Tooltip>}
      {onApprove && e.can_review && <Tooltip title="Approve"><IconButton size="small" color="success" onClick={() => onApprove(e)}><CheckRoundedIcon fontSize="small" /></IconButton></Tooltip>}
      {onReject && e.can_review && <Tooltip title="Reject"><IconButton size="small" color="error" onClick={() => onReject(e)}><CloseRoundedIcon fontSize="small" /></IconButton></Tooltip>}
      {onEdit && e.can_edit && <Tooltip title="Edit"><IconButton size="small" onClick={() => onEdit(e)}><EditRoundedIcon fontSize="small" /></IconButton></Tooltip>}
      {onDelete && e.can_edit && <Tooltip title="Delete"><IconButton size="small" color="error" onClick={() => onDelete(e)}><DeleteOutlineRoundedIcon fontSize="small" /></IconButton></Tooltip>}
    </Box>
  );

  const sortable = (id, label, align) => (
    <TableCell align={align} sortDirection={sortBy === id ? order : false}>
      <TableSortLabel active={sortBy === id} direction={sortBy === id ? order : "desc"} onClick={() => onSort(id)}>{label}</TableSortLabel>
    </TableCell>
  );

  return (
    <Surface sx={{ overflow: "hidden" }}>
      {loading && rows.length === 0 ? (
        <RowsSkeleton />
      ) : rows.length === 0 ? (
        empty || <EmptyState icon={ReceiptLongRoundedIcon} title="No expenses found" description="Try adjusting your filters or search terms." />
      ) : (
        <>
          <TableContainer sx={{ display: { xs: "none", md: "block" }, opacity: loading ? 0.55 : 1, transition: "opacity .2s" }}>
            <Table>
              <TableHead>
                <TableRow>
                  {selectable && <TableCell padding="checkbox" sx={{ pl: 1.5 }}><Checkbox size="small" checked={allSelected} indeterminate={!allSelected && pendingIds.some((id) => selected.includes(id))} disabled={!pendingIds.length} onChange={toggleAll} slotProps={{ input: { "aria-label": "Select all pending" } }} /></TableCell>}
                  {sortable("title", "Expense")}
                  {showEmployee && <TableCell>Employee</TableCell>}
                  {sortable("amount", "Amount", "right")}
                  {sortable("status", "Status")}
                  {sortable("created_at", "Submitted")}
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                <AnimatePresence initial={false}>
                  {rows.map((e, i) => (
                    <TableRow key={e.id} component={motion.tr} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 8) * 0.025 }} hover selected={selected.includes(e.id)} onClick={() => navigate(`/expense/${e.id}`)} sx={{ cursor: "pointer", "&.Mui-selected": { bgcolor: "action.selected" } }}>
                      {selectable && <TableCell padding="checkbox" sx={{ pl: 1.5 }} onClick={(ev) => ev.stopPropagation()}><Checkbox size="small" checked={selected.includes(e.id)} disabled={!selectableRow(e)} onChange={() => toggle(e.id)} slotProps={{ input: { "aria-label": `Select ${e.title}` } }} /></TableCell>}
                      <TableCell sx={{ maxWidth: 320 }}>
                        <Box sx={{ display: "flex", alignItems: "center" }}><Typography noWrap sx={{ fontWeight: 600 }}>{e.title}</Typography><FlagBadge flags={e.flags} /></Box>
                        <Typography variant="caption" color="text.secondary" sx={{ display: "inline-flex", alignItems: "center", gap: 0.5 }}>
                          {e.category}{e.report_title ? ` · ${e.report_title}` : ""}{e.has_receipt && <AttachFileRoundedIcon sx={{ fontSize: 13 }} />}
                        </Typography>
                      </TableCell>
                      {showEmployee && <TableCell><Box sx={{ display: "flex", alignItems: "center", gap: 1.25 }}><UserAvatar name={e.employee_name} size={30} /><Box sx={{ minWidth: 0 }}><Typography variant="body2" noWrap sx={{ fontWeight: 600 }}>{e.employee_name}</Typography><Typography variant="caption" color="text.secondary" noWrap>{e.employee_email}</Typography></Box></Box></TableCell>}
                      <TableCell align="right" sx={{ fontVariantNumeric: "tabular-nums" }}>
                        <Typography sx={{ fontWeight: 700 }}>{formatCurrency(e.amount)}</Typography>
                        {e.currency !== "INR" && <Typography variant="caption" color="text.secondary">{formatMoney(e.original_amount, e.currency)}</Typography>}
                      </TableCell>
                      <TableCell><StatusChip status={e.status} awaiting={e.awaiting} /></TableCell>
                      <TableCell sx={{ color: "text.secondary", whiteSpace: "nowrap" }}>{formatDate(e.created_at)}</TableCell>
                      <TableCell align="right">{actions(e)}</TableCell>
                    </TableRow>
                  ))}
                </AnimatePresence>
              </TableBody>
            </Table>
          </TableContainer>

          <Box sx={{ display: { xs: "grid", md: "none" }, opacity: loading ? 0.55 : 1 }}>
            {rows.map((e) => (
              <Box key={e.id} onClick={() => navigate(`/expense/${e.id}`)} sx={{ p: 2, borderBottom: 1, borderColor: "divider", cursor: "pointer", "&:last-child": { borderBottom: 0 } }}>
                <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1.5, alignItems: "flex-start" }}>
                  {selectable && <Checkbox size="small" sx={{ p: 0.5, mt: -0.25 }} checked={selected.includes(e.id)} disabled={!selectableRow(e)} onClick={(ev) => ev.stopPropagation()} onChange={() => toggle(e.id)} />}
                  <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Typography noWrap sx={{ fontWeight: 700 }}>{e.title}</Typography>
                    <Typography variant="caption" color="text.secondary">{e.category} · {formatDate(e.created_at)}{showEmployee && e.employee_name ? ` · ${e.employee_name}` : ""}</Typography>
                  </Box>
                  <Typography sx={{ fontWeight: 800, fontVariantNumeric: "tabular-nums" }}>{formatCurrency(e.amount)}</Typography>
                </Box>
                <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mt: 1 }}>
                  <Box sx={{ display: "flex", alignItems: "center" }}><StatusChip status={e.status} awaiting={e.awaiting} /><FlagBadge flags={e.flags} /></Box>
                  {actions(e)}
                </Box>
              </Box>
            ))}
          </Box>

          <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 1, p: 2, borderTop: 1, borderColor: "divider" }}>
            <Typography variant="body2" color="text.secondary">{total} expense{total === 1 ? "" : "s"}</Typography>
            {pages > 1 && <Pagination count={pages} page={page} onChange={(_, p) => onPage(p)} color="primary" shape="rounded" siblingCount={0} />}
          </Box>
        </>
      )}
    </Surface>
  );
}

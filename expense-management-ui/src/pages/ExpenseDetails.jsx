import { useCallback, useEffect, useState } from "react";
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Skeleton, Step, StepLabel, Stepper, TextField, Typography } from "@mui/material";
import { alpha } from "@mui/material/styles";
import ReceiptLongRoundedIcon from "@mui/icons-material/ReceiptLongRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import DownloadRoundedIcon from "@mui/icons-material/DownloadRounded";
import OpenInNewRoundedIcon from "@mui/icons-material/OpenInNewRounded";
import ImageNotSupportedRoundedIcon from "@mui/icons-material/ImageNotSupportedRounded";
import HelpOutlineRoundedIcon from "@mui/icons-material/HelpOutlineRounded";
import PaymentsRoundedIcon from "@mui/icons-material/PaymentsRounded";
import SendRoundedIcon from "@mui/icons-material/SendRounded";
import { useNavigate, useParams } from "react-router-dom";
import api from "../api/api";
import { RoleChip, StatusChip, UserAvatar } from "../components/Chips";
import ConfirmDialog from "../components/ConfirmDialog";
import EmptyState from "../components/EmptyState";
import FlagList from "../components/FlagList";
import PageHeader from "../components/PageHeader";
import PolicyCheckPanel from "../components/PolicyCheckPanel";
import Surface from "../components/Surface";
import { Item, Stagger } from "../components/motion";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { usePolicyCheck } from "../hooks/usePolicyCheck";
import { getErrorMessage } from "../utils/errors";
import { formatCurrency, formatDate, formatDateTime, timeAgo } from "../utils/format";
import { formatMoney } from "../utils/constants";
import { saveBlob } from "../utils/download";
import { statusColors } from "../theme/tokens";

const EVENT_LABELS = {
  EXPENSE_CREATED: "Submitted", EXPENSE_CREATED_WITH_RECEIPT: "Created", EXPENSE_SUBMITTED: "Submitted for approval", EXPENSE_DRAFT_SAVED: "Saved as draft",
  EXPENSE_UPDATED: "Edited", RECEIPT_UPLOADED: "Receipt replaced", EXPENSE_MANAGER_APPROVED: "Approved by manager", EXPENSE_APPROVED: "Approved",
  EXPENSE_REJECTED: "Rejected", EXPENSE_AUTO_REJECTED: "Auto-rejected by policy", EXPENSE_INFO_REQUESTED: "Information requested",
  EXPENSE_INFO_PROVIDED: "Information provided", EXPENSE_ESCALATED: "Escalated to admin", EXPENSE_PAID: "Marked as paid",
  EXPENSE_DELETED: "Moved to trash", EXPENSE_RESTORED: "Restored from trash",
};
const EVENT_COLORS = { EXPENSE_APPROVED: statusColors.APPROVED, EXPENSE_MANAGER_APPROVED: statusColors.APPROVED, EXPENSE_PAID: statusColors.PAID, EXPENSE_REJECTED: statusColors.REJECTED, EXPENSE_AUTO_REJECTED: statusColors.REJECTED, EXPENSE_ESCALATED: statusColors.AWAITING_ADMIN, EXPENSE_INFO_REQUESTED: statusColors.NEEDS_INFO };

function Meta({ label, children }) {
  return (
    <Box>
      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, textTransform: "uppercase", letterSpacing: ".05em" }}>{label}</Typography>
      <Typography sx={{ fontWeight: 600, mt: 0.25 }} component="div">{children || "—"}</Typography>
    </Box>
  );
}

function stageOf(e) {
  const showAdmin = e.needs_admin || e.awaiting === "ADMIN" || Boolean(e.manager_approved_at);
  const steps = ["Submitted", "Manager review", ...(showAdmin ? ["Admin approval"] : []), "Approved", "Paid"];
  let active = 0;
  if (e.status === "PENDING" || e.status === "NEEDS_INFO") active = e.awaiting === "ADMIN" && showAdmin ? 2 : 1;
  if (e.status === "APPROVED") active = steps.length - 2;
  if (e.status === "PAID") active = steps.length;
  return { steps, active };
}

export default function ExpenseDetails() {
  const { id } = useParams();
  const { user, role } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [expense, setExpense] = useState(null);
  const [timeline, setTimeline] = useState([]);
  const [comments, setComments] = useState([]);
  const [text, setText] = useState("");
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState(null);
  const [dialog, setDialog] = useState(null); // approve | reject | info | delete | pay
  const [pay, setPay] = useState({ reference: "", date: "" });
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [detail, events, thread] = await Promise.all([api.get(`/expenses/${id}`), api.get(`/expenses/${id}/timeline`), api.get(`/expenses/${id}/comments`)]);
      setExpense(detail.data);
      setTimeline(events.data);
      setComments(thread.data);
    } catch (e) { setError(getErrorMessage(e, "Could not load this expense")); }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!expense?.has_receipt) return undefined;
    let url;
    let active = true;
    api.get(`/expenses/${id}/receipt`, { responseType: "blob" }).then((res) => {
      if (!active) return;
      url = URL.createObjectURL(res.data);
      setReceipt({ url, type: res.data.type });
    }).catch(() => {});
    return () => { active = false; if (url) URL.revokeObjectURL(url); };
  }, [expense?.has_receipt, expense?.receipt_filename, id]);

  const open = expense && ["DRAFT", "PENDING", "NEEDS_INFO"].includes(expense.status);
  const impact = usePolicyCheck({
    category: expense?.category, amount: expense?.original_amount, currency: expense?.currency, expenseDate: expense?.expense_date,
    employeeId: role !== "EMPLOYEE" ? expense?.employee_id : null, expenseId: expense?.id, enabled: Boolean(open),
  });

  if (error) return <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => navigate(-1)}>Go back</Button>}>{error}</Alert>;
  if (!expense) return <Box sx={{ display: "grid", gap: 3 }}><Skeleton width={320} height={48} /><Skeleton variant="rounded" height={420} sx={{ borderRadius: 5 }} /></Box>;

  const isOwner = expense.employee_id === user.id;
  const back = role === "EMPLOYEE" ? "/expenses" : "/approvals";
  const { steps, active } = stageOf(expense);
  const foreign = expense.currency !== "INR";

  const run = async (fn, success, after) => {
    setBusy(true);
    try { const res = await fn(); toast.success(res?.data?.message && success === true ? res.data.message : success); setDialog(null); after ? after() : load(); }
    catch (e) { toast.error(getErrorMessage(e, "Action failed")); }
    finally { setBusy(false); }
  };

  const downloadReceipt = async () => {
    try { saveBlob((await api.get(`/expenses/${id}/receipt`, { responseType: "blob" })).data, expense.receipt_filename || "receipt"); }
    catch (e) { toast.error(getErrorMessage(e, "Download failed")); }
  };

  const postComment = async () => {
    if (!text.trim()) return;
    setPosting(true);
    try { await api.post(`/expenses/${id}/comments`, { body: text.trim() }); setText(""); await load(); }
    catch (e) { toast.error(getErrorMessage(e, "Could not post comment")); }
    finally { setPosting(false); }
  };

  const submitDraft = () => run(async () => { const r = await api.post(`/expenses/${id}/submit`); if (r.data.status === "REJECTED") toast.error(r.data.review_comment); return r; }, "Submitted for approval");

  return (
    <Stagger sx={{ display: "grid", gap: 3 }}>
      <PageHeader
        icon={ReceiptLongRoundedIcon} title={expense.title} subtitle={expense.submitted_at ? `Submitted ${formatDateTime(expense.submitted_at)}` : `Created ${formatDateTime(expense.created_at)}`}
        crumbs={[{ label: role === "EMPLOYEE" ? "My expenses" : "Approvals", to: back }, { label: "Details" }]}
        actions={<>
          {expense.status === "DRAFT" && isOwner && <Button variant="contained" startIcon={<SendRoundedIcon />} onClick={submitDraft} disabled={busy || !expense.has_receipt}>Submit</Button>}
          {expense.can_edit && <Button variant="outlined" startIcon={<EditRoundedIcon />} onClick={() => navigate(`/expense/edit/${id}`)}>Edit</Button>}
          {expense.can_edit && <Button variant="outlined" color="error" startIcon={<DeleteOutlineRoundedIcon />} onClick={() => setDialog("delete")}>Delete</Button>}
          {expense.can_review && <Button variant="outlined" startIcon={<HelpOutlineRoundedIcon />} onClick={() => setDialog("info")}>Ask for info</Button>}
          {expense.can_review && <Button variant="contained" color="error" startIcon={<CloseRoundedIcon />} onClick={() => setDialog("reject")}>Reject</Button>}
          {expense.can_review && <Button variant="contained" startIcon={<CheckRoundedIcon />} onClick={() => setDialog("approve")}>{role === "MANAGER" && expense.needs_admin ? "Approve & forward" : "Approve"}</Button>}
          {expense.can_pay && <Button variant="contained" color="success" startIcon={<PaymentsRoundedIcon />} onClick={() => setDialog("pay")}>Mark as paid</Button>}
        </>}
      />

      {expense.status === "DRAFT" && !expense.has_receipt && isOwner && <Alert severity="info">This draft has no receipt yet. Edit it to attach one, then submit.</Alert>}
      {expense.deleted_at && <Alert severity="warning">This expense is in the trash.</Alert>}
      {expense.escalated_at && expense.status === "PENDING" && <Alert severity="warning">Escalated to the administrator because the manager review was overdue.</Alert>}

      {expense.status !== "DRAFT" && expense.status !== "REJECTED" && (
        <Item>
          <Surface sx={{ p: { xs: 2, md: 3 }, overflowX: "auto" }}>
            <Stepper activeStep={active} alternativeLabel sx={{ minWidth: 460 }}>
              {steps.map((label) => <Step key={label}><StepLabel>{label}</StepLabel></Step>)}
            </Stepper>
          </Surface>
        </Item>
      )}

      <Box sx={{ display: "grid", gap: 3, gridTemplateColumns: { xs: "1fr", lg: "1.1fr 1fr" }, alignItems: "start" }}>
        <Box sx={{ display: "grid", gap: 3 }}>
          <Item>
            <Surface sx={{ p: { xs: 2.5, md: 3.5 } }}>
              <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 2, mb: 3 }}>
                <Box>
                  <Typography variant="overline" color="text.secondary">Amount</Typography>
                  <Typography variant="h3" sx={{ fontSize: { xs: "2rem", md: "2.6rem" }, background: (t) => t.custom.gradients.brandSoft, WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>{formatCurrency(expense.amount)}</Typography>
                  {foreign && <Typography variant="body2" color="text.secondary">{formatMoney(expense.original_amount, expense.currency)} @ ₹{expense.exchange_rate} per {expense.currency}</Typography>}
                </Box>
                <StatusChip status={expense.status} awaiting={expense.awaiting} size="medium" />
              </Box>
              <Box sx={{ display: "grid", gap: 3, gridTemplateColumns: { xs: "1fr 1fr", sm: "repeat(3, 1fr)" } }}>
                <Meta label="Category">{expense.category}</Meta>
                <Meta label="Expense date">{expense.expense_date ? formatDate(expense.expense_date) : null}</Meta>
                <Meta label="Report">{expense.report_title}</Meta>
                <Meta label="Employee"><Box sx={{ display: "flex", alignItems: "center", gap: 1 }}><UserAvatar name={expense.employee_name} size={26} /><span>{expense.employee_name}</span></Box></Meta>
                <Meta label="Department">{expense.department}</Meta>
                {expense.manager_approved_by && <Meta label="Manager approved">{expense.manager_approved_by}</Meta>}
                {(expense.approved_by) && <Meta label={expense.status === "REJECTED" ? "Rejected by" : "Final decision"}>{expense.approved_by}</Meta>}
                {expense.approved_at && <Meta label="Decided on">{formatDate(expense.approved_at)}</Meta>}
              </Box>
              {expense.description && <Box sx={{ mt: 3 }}><Meta label="Description"><Typography sx={{ fontWeight: 400, whiteSpace: "pre-wrap" }}>{expense.description}</Typography></Meta></Box>}
              {expense.flags.length > 0 && <Box sx={{ mt: 3 }}><FlagList flags={expense.flags} /></Box>}
              {expense.review_comment && (
                <Box sx={{ mt: 3, p: 2, borderRadius: 3, bgcolor: (t) => alpha(expense.status === "REJECTED" ? t.palette.error.main : t.palette.success.main, 0.1), borderLeft: 4, borderColor: expense.status === "REJECTED" ? "error.main" : "success.main" }}>
                  <Typography variant="caption" sx={{ fontWeight: 700 }}>REVIEWER NOTE</Typography>
                  <Typography>{expense.review_comment}</Typography>
                </Box>
              )}
              {expense.status === "PAID" && (
                <Box sx={{ mt: 3, p: 2, borderRadius: 3, bgcolor: (t) => alpha(statusColors.PAID, t.custom.dark ? 0.18 : 0.1), borderLeft: 4, borderColor: statusColors.PAID }}>
                  <Typography variant="caption" sx={{ fontWeight: 700 }}>REIMBURSED</Typography>
                  <Typography>Paid on {formatDate(expense.paid_at)} by {expense.paid_by} · Ref <b>{expense.payment_reference}</b></Typography>
                </Box>
              )}
            </Surface>
          </Item>

          {open && impact && <Item><PolicyCheckPanel check={impact} title="Budget & policy impact" /></Item>}

          {expense.status !== "DRAFT" && (
            <Item>
              <Surface sx={{ p: { xs: 2.5, md: 3.5 } }}>
                <Typography variant="h6" sx={{ mb: 2, fontSize: "1.05rem" }}>Discussion</Typography>
                {comments.length === 0 && <Typography color="text.secondary" sx={{ mb: 2 }}>No messages yet. Approvers can ask questions here and you can reply.</Typography>}
                <Box sx={{ display: "grid", gap: 1.5, mb: 2.5 }}>
                  {comments.map((c) => {
                    const info = c.kind === "INFO_REQUEST";
                    return (
                      <Box key={c.id} sx={{ display: "flex", gap: 1.5 }}>
                        <UserAvatar name={c.author} size={34} />
                        <Box sx={{ flex: 1, p: 1.5, borderRadius: 3, bgcolor: (t) => (info ? alpha(statusColors.NEEDS_INFO, 0.12) : t.custom.surfaceAlt), border: info ? "1px solid rgba(14,165,233,.35)" : "none" }}>
                          <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap", mb: 0.25 }}>
                            <Typography variant="body2" sx={{ fontWeight: 700 }}>{c.author}</Typography>
                            <RoleChip role={c.author_role} />
                            {info && <Typography variant="caption" sx={{ fontWeight: 700, color: "#0EA5E9" }}>INFORMATION REQUESTED</Typography>}
                            <Typography variant="caption" color="text.secondary" sx={{ ml: "auto" }}>{timeAgo(c.created_at)}</Typography>
                          </Box>
                          <Typography sx={{ whiteSpace: "pre-wrap" }}>{c.body}</Typography>
                        </Box>
                      </Box>
                    );
                  })}
                </Box>
                {!expense.deleted_at && (
                  <Box sx={{ display: "flex", gap: 1, alignItems: "flex-start" }}>
                    <TextField fullWidth size="small" multiline maxRows={4} placeholder={expense.status === "NEEDS_INFO" && isOwner ? "Reply to the approver…" : "Write a message…"} value={text} onChange={(e) => setText(e.target.value)} slotProps={{ htmlInput: { maxLength: 1000 } }} />
                    <IconButton color="primary" onClick={postComment} disabled={posting || !text.trim()} aria-label="Send message" sx={{ mt: 0.25 }}><SendRoundedIcon /></IconButton>
                  </Box>
                )}
              </Surface>
            </Item>
          )}

          <Item>
            <Surface sx={{ p: { xs: 2.5, md: 3.5 } }}>
              <Typography variant="h6" sx={{ mb: 2.5, fontSize: "1.05rem" }}>Activity</Typography>
              <Box sx={{ position: "relative", pl: 3.5, "&::before": { content: '""', position: "absolute", left: 9, top: 6, bottom: 6, width: 2, bgcolor: "divider" } }}>
                {timeline.map((ev, i) => (
                  <Box key={ev.id} sx={{ position: "relative", pb: i === timeline.length - 1 ? 0 : 2.5 }}>
                    <Box sx={{ position: "absolute", left: -32, top: 3, width: 14, height: 14, borderRadius: "50%", bgcolor: EVENT_COLORS[ev.action] || "primary.main", border: (t) => `3px solid ${t.palette.background.paper}`, boxShadow: (t) => `0 0 0 2px ${alpha(EVENT_COLORS[ev.action] || t.palette.primary.main, 0.35)}` }} />
                    <Typography sx={{ fontWeight: 700 }}>{EVENT_LABELS[ev.action] || ev.action.replace(/_/g, " ").toLowerCase()}</Typography>
                    <Typography variant="body2" color="text.secondary">{ev.actor ? `${ev.actor} · ` : ""}{formatDateTime(ev.created_at)}</Typography>
                    {ev.details?.comment && <Typography variant="body2" sx={{ mt: 0.5, fontStyle: "italic" }}>“{ev.details.comment}”</Typography>}
                    {ev.details?.reference && <Typography variant="body2" sx={{ mt: 0.5 }}>Reference {ev.details.reference}</Typography>}
                  </Box>
                ))}
                {timeline.length === 0 && <Typography color="text.secondary">No recorded activity.</Typography>}
              </Box>
            </Surface>
          </Item>
        </Box>

        <Item>
          <Surface sx={{ p: { xs: 2.5, md: 3 }, position: { lg: "sticky" }, top: { lg: 96 } }}>
            <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 2, gap: 1, flexWrap: "wrap" }}>
              <Typography variant="h6" sx={{ fontSize: "1.05rem" }}>Receipt</Typography>
              {expense.has_receipt && (
                <Box sx={{ display: "flex", gap: 1 }}>
                  {receipt && <Button size="small" startIcon={<OpenInNewRoundedIcon />} onClick={() => window.open(receipt.url, "_blank", "noopener")}>Open</Button>}
                  <Button size="small" startIcon={<DownloadRoundedIcon />} onClick={downloadReceipt}>Download</Button>
                </Box>
              )}
            </Box>
            {!expense.has_receipt ? <EmptyState compact icon={ImageNotSupportedRoundedIcon} title="No receipt attached" />
              : !receipt ? <Skeleton variant="rounded" height={380} sx={{ borderRadius: 3 }} />
              : receipt.type === "application/pdf" ? <Box component="iframe" title="Receipt" src={receipt.url} sx={{ width: "100%", height: 520, border: 0, borderRadius: 3, bgcolor: "action.hover" }} />
              : <Box component="img" src={receipt.url} alt="Receipt" sx={{ width: "100%", maxHeight: 560, objectFit: "contain", borderRadius: 3, bgcolor: "action.hover" }} />}
          </Surface>
        </Item>
      </Box>

      <ConfirmDialog
        open={dialog === "approve" || dialog === "reject"} loading={busy} onClose={() => setDialog(null)}
        tone={dialog === "reject" ? "error" : "primary"} title={dialog === "reject" ? "Reject this expense?" : "Approve this expense?"}
        message={`${formatCurrency(expense.amount)} · ${expense.employee_name}${dialog === "approve" && role === "MANAGER" && expense.needs_admin ? " — will be forwarded to the administrator for final approval." : ""}`}
        confirmLabel={dialog === "reject" ? "Reject" : "Approve"} reasonLabel={dialog === "reject" ? "Reason for rejection" : "Comment (optional)"} reasonRequired={dialog === "reject"}
        onConfirm={(comment) => run(() => api.post(`/approvals/${id}/${dialog}`, { comment: comment || null }), true)}
      />
      <ConfirmDialog
        open={dialog === "info"} loading={busy} onClose={() => setDialog(null)} title="Ask the employee for information" message="The expense is paused until they reply."
        confirmLabel="Send request" reasonLabel="What do you need?" reasonRequired onConfirm={(body) => run(() => api.post(`/approvals/${id}/request-info`, { body }), "Request sent")}
      />
      <ConfirmDialog
        open={dialog === "delete"} loading={busy} tone="error" onClose={() => setDialog(null)} title="Move this expense to trash?" message="An administrator can restore it until the retention period ends." confirmLabel="Move to trash"
        onConfirm={() => run(() => api.delete(`/expenses/${id}`), "Moved to trash", () => navigate(back, { replace: true }))}
      />
      <Dialog open={dialog === "pay"} onClose={() => !busy && setDialog(null)} fullWidth maxWidth="xs">
        <DialogTitle>Mark as paid</DialogTitle>
        <DialogContent sx={{ display: "grid", gap: 2, pt: "12px !important" }}>
          <Typography color="text.secondary">{formatCurrency(expense.amount)} to {expense.employee_name}</Typography>
          <TextField autoFocus label="Payment reference (UTR / cheque no.)" value={pay.reference} onChange={(e) => setPay({ ...pay, reference: e.target.value })} />
          <TextField type="date" label="Paid on" value={pay.date} onChange={(e) => setPay({ ...pay, date: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} helperText="Leave empty for today" />
        </DialogContent>
        <DialogActions sx={{ p: 3, pt: 1 }}>
          <Button color="inherit" onClick={() => setDialog(null)} disabled={busy}>Cancel</Button>
          <Button variant="contained" color="success" disabled={busy || pay.reference.trim().length < 2} onClick={() => run(() => api.post("/payments/mark-paid", { expense_ids: [id], reference: pay.reference, paid_on: pay.date || null }), "Marked as paid")}>Confirm payment</Button>
        </DialogActions>
      </Dialog>
    </Stagger>
  );
}

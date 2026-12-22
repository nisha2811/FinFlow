import { useCallback, useEffect, useState } from "react";
import { Alert, Box, Button, Typography } from "@mui/material";
import PaymentsRoundedIcon from "@mui/icons-material/PaymentsRounded";
import HourglassTopRoundedIcon from "@mui/icons-material/HourglassTopRounded";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import CancelRoundedIcon from "@mui/icons-material/CancelRounded";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import FactCheckRoundedIcon from "@mui/icons-material/FactCheckRounded";
import GroupsRoundedIcon from "@mui/icons-material/GroupsRounded";
import SupervisorAccountRoundedIcon from "@mui/icons-material/SupervisorAccountRounded";
import ReceiptLongRoundedIcon from "@mui/icons-material/ReceiptLongRounded";
import ArrowForwardRoundedIcon from "@mui/icons-material/ArrowForwardRounded";
import { useNavigate } from "react-router-dom";
import api from "../api/api";
import { CategoryDonut, ChartCard, RankedBars, TrendChart } from "../components/Charts";
import BudgetBar from "../components/BudgetBar";
import PaymentsOutlinedIcon from "@mui/icons-material/PaymentsOutlined";
import AccountBalanceWalletRoundedIcon from "@mui/icons-material/AccountBalanceWalletRounded";
import { StatusChip } from "../components/Chips";
import EmptyState from "../components/EmptyState";
import { Item, Stagger } from "../components/motion";
import { PageSkeleton } from "../components/Skeletons";
import StatCard from "../components/StatCard";
import Surface from "../components/Surface";
import { useAuth } from "../context/AuthContext";
import { formatCurrency, formatCurrencyWhole, timeAgo } from "../utils/format";
import { drillToMonth } from "../utils/drill";
import { getErrorMessage } from "../utils/errors";

const ENDPOINTS = { ADMIN: "/dashboard", MANAGER: "/dashboard/manager_dashboard", EMPLOYEE: "/dashboard/employee_dashboard" };

const COPY = {
  ADMIN: { title: "Organisation overview", sub: "Spending, approvals and workforce health across FinFlow." },
  MANAGER: { title: "Team overview", sub: "Everything happening with your team's expenses." },
  EMPLOYEE: { title: "Your expenses", sub: "Track what you've submitted and what's been approved." },
};

export default function Dashboard() {
  const { role, user } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await api.get(ENDPOINTS[role]);
      setData(res.data);
      setError("");
    } catch (e) {
      setError(getErrorMessage(e, "Could not load the dashboard"));
    }
  }, [role]);

  useEffect(() => { load(); }, [load]);

  if (error && !data) return <Alert severity="error" action={<Button color="inherit" size="small" onClick={load}>Retry</Button>}>{error}</Alert>;
  if (!data) return <PageSkeleton />;

  const approver = role !== "EMPLOYEE";
  const copy = COPY[role];

  return (
    <Stagger sx={{ display: "grid", gap: 3 }}>
      {/* Hero */}
      <Item>
        <Box sx={{ position: "relative", overflow: "hidden", borderRadius: 1, p: { xs: 3, md: 4.5 }, color: "#fff", background: (t) => t.custom.gradients.hero, boxShadow: (t) => t.custom.shadow.md }}>
          <Box sx={{ position: "absolute", top: -80, right: -40, width: 280, height: 280, borderRadius: "50%", background: "rgba(255,255,255,.12)", animation: "ff-drift 12s ease-in-out infinite" }} />
          <Box sx={{ position: "absolute", bottom: -110, right: "26%", width: 220, height: 220, borderRadius: "50%", background: "rgba(99,102,241,.35)", filter: "blur(30px)", animation: "ff-float 10s ease-in-out infinite" }} />
          <Box sx={{ position: "relative", display: "flex", justifyContent: "space-between", gap: 3, flexWrap: "wrap", alignItems: "flex-end" }}>
            <Box>
              <Typography variant="overline" sx={{ opacity: 0.8 }}>{copy.title}</Typography>
              <Typography variant="h4" sx={{ fontSize: { xs: "1.6rem", md: "2.15rem" }, mb: 0.75 }}>Welcome back, {user?.name?.split(" ")[0]}</Typography>
              <Typography sx={{ opacity: 0.85, maxWidth: 520 }}>{copy.sub}</Typography>
              <Box sx={{ display: "flex", gap: 1.5, mt: 3, flexWrap: "wrap" }}>
                {role !== "ADMIN" && <Button variant="contained" onClick={() => navigate("/create-expense")} startIcon={<AddRoundedIcon />} sx={{ bgcolor: "#fff", color: "#1E1B4B", background: "#fff", boxShadow: "none", "&:hover": { background: "#EEF2FF" } }}>New expense</Button>}
                {approver && <Button variant="outlined" onClick={() => navigate("/approvals")} startIcon={<FactCheckRoundedIcon />} sx={{ color: "#fff", borderColor: "rgba(255,255,255,.5)", "&:hover": { borderColor: "#fff", bgcolor: "rgba(255,255,255,.12)" } }}>Review approvals{data.pending ? ` (${data.pending})` : ""}</Button>}
                {role === "EMPLOYEE" && <Button variant="outlined" onClick={() => navigate("/expenses")} startIcon={<ReceiptLongRoundedIcon />} sx={{ color: "#fff", borderColor: "rgba(255,255,255,.5)", "&:hover": { borderColor: "#fff", bgcolor: "rgba(255,255,255,.12)" } }}>My expenses</Button>}
              </Box>
            </Box>
            <Box sx={{ textAlign: { xs: "left", md: "right" } }}>
              <Typography variant="caption" sx={{ opacity: 0.8, fontWeight: 600 }}>AWAITING DECISION</Typography>
              <Typography variant="h3" sx={{ fontSize: { xs: "1.9rem", md: "2.6rem" } }}>{formatCurrencyWhole(data.pending_amount)}</Typography>
              <Typography variant="body2" sx={{ opacity: 0.85 }}>{data.pending} pending request{data.pending === 1 ? "" : "s"}</Typography>
            </Box>
          </Box>
        </Box>
      </Item>

      {role === "EMPLOYEE" && data.needs_info > 0 && (
        <Item><Alert severity="info" action={<Button color="inherit" size="small" onClick={() => navigate("/expenses?status=NEEDS_INFO")}>Respond</Button>}>{data.needs_info} expense{data.needs_info === 1 ? " needs" : "s need"} more information from you.</Alert></Item>
      )}
      {role === "EMPLOYEE" && data.drafts > 0 && (
        <Item><Alert severity="warning" action={<Button color="inherit" size="small" onClick={() => navigate("/expenses?status=DRAFT")}>Finish</Button>}>You have {data.drafts} unsubmitted draft{data.drafts === 1 ? "" : "s"}.</Alert></Item>
      )}
      {role === "ADMIN" && data.approved > 0 && (
        <Item><Alert severity="success" icon={<PaymentsOutlinedIcon />} action={<Button color="inherit" size="small" onClick={() => navigate("/payments")}>Pay now</Button>}>{formatCurrencyWhole(data.approved_amount)} of approved claims is waiting for reimbursement.</Alert></Item>
      )}
      {role === "ADMIN" && data.unassigned_employees > 0 && (
        <Item><Alert severity="warning" action={<Button color="inherit" size="small" onClick={() => navigate("/team-assignments")}>Assign now</Button>}>{data.unassigned_employees} employee{data.unassigned_employees === 1 ? " has" : "s have"} no manager — their expenses land in the admin queue.</Alert></Item>
      )}

      {/* KPIs */}
      <Box sx={{ display: "grid", gap: 2.5, gridTemplateColumns: { xs: "1fr 1fr", lg: "repeat(4, 1fr)" } }}>
        <StatCard label="Total submitted" value={data.total_amount} currency icon={PaymentsRoundedIcon} accent="brand" hint={`${data.total_expenses} expenses`} />
        <StatCard label="Pending" value={data.pending} icon={HourglassTopRoundedIcon} accent="amber" hint={formatCurrencyWhole(data.pending_amount)} onClick={() => navigate(approver ? "/approvals" : "/expenses")} />
        <StatCard label="Approved" value={data.approved + data.paid} icon={CheckCircleRoundedIcon} accent="emerald" hint={`${formatCurrencyWhole(data.approved_amount + data.paid_amount)} · ${data.paid} paid`} />
        <StatCard label="Rejected" value={data.rejected} icon={CancelRoundedIcon} accent="rose" hint={data.approval_rate != null ? `${data.approval_rate}% approval rate` : "No decisions yet"} />
      </Box>

      {role === "ADMIN" && (
        <Box sx={{ display: "grid", gap: 2.5, gridTemplateColumns: { xs: "1fr", sm: "repeat(3, 1fr)" } }}>
          <StatCard label="Employees" value={data.employees} icon={GroupsRoundedIcon} accent="sky" onClick={() => navigate("/user-management")} />
          <StatCard label="Managers" value={data.managers} icon={SupervisorAccountRoundedIcon} accent="indigo" onClick={() => navigate("/team-assignments")} />
          <StatCard label="Largest expense" value={data.highest_expense} currency icon={PaymentsRoundedIcon} accent="amber" hint={`Top category: ${data.most_used_category}`} />
        </Box>
      )}
      {role === "MANAGER" && (
        <Box sx={{ display: "grid", gap: 2.5, gridTemplateColumns: { xs: "1fr", sm: "repeat(2, 1fr)" } }}>
          <StatCard label="Team size" value={data.team_size} icon={GroupsRoundedIcon} accent="sky" onClick={() => navigate("/my-employees")} />
          <StatCard label="Largest expense" value={data.highest_expense} currency icon={PaymentsRoundedIcon} accent="amber" hint={`Top category: ${data.most_used_category}`} />
        </Box>
      )}

      {/* Charts */}
      <Item>
        <Box sx={{ display: "grid", gap: 3, gridTemplateColumns: { xs: "1fr", lg: "2fr 1fr" } }}>
          <ChartCard title="Spending trend" subtitle="Last 6 months · click a month to drill in"><TrendChart data={data.monthly} onSelect={(m) => navigate(drillToMonth(role, m.month))} /></ChartCard>
          <ChartCard title="By category" subtitle="Click a slice to see its expenses"><CategoryDonut data={data.categories} onSelect={(c) => navigate(`${approver ? "/approvals" : "/expenses"}?status=&category=${encodeURIComponent(c.category || c.name)}`)} /></ChartCard>
        </Box>
      </Item>

      {data.budgets?.length > 0 && (
        <Item>
          <Surface sx={{ p: { xs: 2.25, md: 3 } }}>
            <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 2 }}>
              <Typography variant="h6" sx={{ fontSize: "1.05rem", display: "flex", alignItems: "center", gap: 1 }}><AccountBalanceWalletRoundedIcon color="primary" fontSize="small" /> Budgets this month</Typography>
              <Button size="small" endIcon={<ArrowForwardRoundedIcon />} onClick={() => navigate("/budgets")}>Open planner</Button>
            </Box>
            <Box sx={{ display: "grid", gap: 2.5, gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" } }}>{data.budgets.map((b) => <BudgetBar key={b.id} budget={b} compact />)}</Box>
          </Surface>
        </Item>
      )}

      <Item>
        <Box sx={{ display: "grid", gap: 3, gridTemplateColumns: { xs: "1fr", lg: approver ? "1fr 1.4fr" : "1fr" } }}>
          {approver && (
            <ChartCard title="Top spenders" subtitle="By total submitted amount">
              {data.top_spenders.length ? <RankedBars items={data.top_spenders.map((s) => ({ label: s.employee, value: s.amount, meta: `${s.count} claim${s.count === 1 ? "" : "s"}` }))} /> : <EmptyState compact title="No data yet" />}
            </ChartCard>
          )}
          <Surface sx={{ p: { xs: 2.25, md: 3 } }}>
            <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 1.5 }}>
              <Typography variant="h6" sx={{ fontSize: "1.05rem" }}>Recent activity</Typography>
              <Button size="small" endIcon={<ArrowForwardRoundedIcon />} onClick={() => navigate(approver ? "/approvals" : "/expenses")}>View all</Button>
            </Box>
            {data.recent.length === 0 ? (
              <EmptyState compact icon={ReceiptLongRoundedIcon} title="Nothing here yet" description="New expenses will appear in this feed." />
            ) : (
              data.recent.map((e) => (
                <Box key={e.id} onClick={() => navigate(`/expense/${e.id}`)} sx={{ display: "flex", alignItems: "center", gap: 2, py: 1.5, px: 1, mx: -1, borderRadius: 1, cursor: "pointer", transition: "background-color .15s", "&:hover": { bgcolor: "action.hover" } }}>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography noWrap sx={{ fontWeight: 600 }}>{e.title}</Typography>
                    <Typography variant="caption" color="text.secondary">{approver && e.employee_name ? `${e.employee_name} · ` : ""}{e.category} · {timeAgo(e.created_at)}</Typography>
                  </Box>
                  <Typography sx={{ fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{formatCurrency(e.amount)}</Typography>
                  <StatusChip status={e.status} awaiting={e.awaiting} />
                </Box>
              ))
            )}
          </Surface>
        </Box>
      </Item>
    </Stagger>
  );
}

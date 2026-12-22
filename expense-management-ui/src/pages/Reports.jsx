import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import MailOutlineRoundedIcon from "@mui/icons-material/MailOutlineRounded";
import TrendingDownRoundedIcon from "@mui/icons-material/TrendingDownRounded";
import { drillToMonth } from "../utils/drill";
import { statusColors } from "../theme/tokens";
import { Alert, Box, Button, ToggleButton, ToggleButtonGroup, Typography } from "@mui/material";
import InsightsRoundedIcon from "@mui/icons-material/InsightsRounded";
import DownloadRoundedIcon from "@mui/icons-material/DownloadRounded";
import PaymentsRoundedIcon from "@mui/icons-material/PaymentsRounded";
import TrendingUpRoundedIcon from "@mui/icons-material/TrendingUpRounded";
import PercentRoundedIcon from "@mui/icons-material/PercentRounded";
import CategoryRoundedIcon from "@mui/icons-material/CategoryRounded";
import api from "../api/api";
import { CategoryDonut, ChartCard, RankedBars, TrendChart } from "../components/Charts";
import { Item, Stagger } from "../components/motion";
import PageHeader from "../components/PageHeader";
import { PageSkeleton } from "../components/Skeletons";
import StatCard from "../components/StatCard";
import Surface from "../components/Surface";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { getErrorMessage } from "../utils/errors";
import { formatCurrency, formatCurrencyWhole } from "../utils/format";
import { saveBlob } from "../utils/download";

const STATUS_COLORS = statusColors;
const STATUS_LABELS = { DRAFT: "Draft", PENDING: "Pending", NEEDS_INFO: "Needs info", APPROVED: "Approved", PAID: "Paid", REJECTED: "Rejected" };

function Delta({ pct, label }) {
  if (pct == null) return <Typography variant="body2" color="text.secondary">{label}: no data</Typography>;
  const up = pct > 0;
  const Icon = up ? TrendingUpRoundedIcon : TrendingDownRoundedIcon;
  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
      <Icon sx={{ color: up ? "error.main" : "success.main" }} fontSize="small" />
      <Typography variant="body2"><b>{up ? "+" : ""}{pct}%</b> <Typography component="span" variant="body2" color="text.secondary">{label}</Typography></Typography>
    </Box>
  );
}

export default function Reports() {
  const { role } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const list = role === "EMPLOYEE" ? "/expenses" : "/approvals";
  const [months, setMonths] = useState(6);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const approver = role !== "EMPLOYEE";

  useEffect(() => {
    let active = true;
    api.get("/reports/overview", { params: { months } })
      .then((r) => active && (setData(r.data), setError("")))
      .catch((e) => active && setError(getErrorMessage(e, "Could not load reports")));
    return () => { active = false; };
  }, [months]);

  const exportAs = async (kind) => {
    try {
      const res = await api.get(`/expenses/export/${kind}`, { responseType: "blob" });
      saveBlob(res.data, `expenses.${kind === "excel" ? "xlsx" : "csv"}`);
      toast.success("Export downloaded");
    } catch (e) { toast.error(getErrorMessage(e, "Export failed")); }
  };

  const emailMe = async () => {
    try { toast.success((await api.post("/reports/send-now", null, { params: { months } })).data.message); }
    catch (e) { toast.error(getErrorMessage(e, "Could not queue the report")); }
  };

  if (error) return <Alert severity="error">{error}</Alert>;
  if (!data) return <PageSkeleton />;

  const { summary } = data;
  const statusItems = ["PENDING", "NEEDS_INFO", "APPROVED", "PAID", "REJECTED"].map((s) => ({ key: s, label: STATUS_LABELS[s], value: summary.amount_by_status[s], meta: `${summary.by_status[s]} claims`, color: STATUS_COLORS[s] }));

  return (
    <Stagger sx={{ display: "grid", gap: 3 }}>
      <PageHeader
        icon={InsightsRoundedIcon} title="Reports & analytics" subtitle={approver ? "Spend analysis for the people you oversee." : "A breakdown of your own spending."}
        actions={<>
          <ToggleButtonGroup exclusive size="small" value={months} onChange={(_, v) => v && setMonths(v)} aria-label="Period">
            {[3, 6, 12].map((m) => <ToggleButton key={m} value={m} sx={{ px: 2 }}>{m}M</ToggleButton>)}
          </ToggleButtonGroup>
          <Button variant="outlined" startIcon={<MailOutlineRoundedIcon />} onClick={emailMe}>Email me</Button>
          {approver && <><Button variant="outlined" startIcon={<DownloadRoundedIcon />} onClick={() => exportAs("excel")}>Excel</Button><Button variant="outlined" startIcon={<DownloadRoundedIcon />} onClick={() => exportAs("csv")}>CSV</Button></>}
        </>}
      />
      <Box sx={{ display: "grid", gap: 2.5, gridTemplateColumns: { xs: "1fr 1fr", lg: "repeat(4, 1fr)" } }}>
        <StatCard label="Total spend" value={summary.total_amount} currency icon={PaymentsRoundedIcon} accent="brand" hint={`${summary.count} expenses`} />
        <StatCard label="Largest claim" value={data.highest_expense} currency icon={TrendingUpRoundedIcon} accent="amber" />
        <StatCard label="Approval rate" value={data.approval_rate == null ? "—" : data.approval_rate} format={(n) => `${Math.round(n)}%`} icon={PercentRoundedIcon} accent="indigo" hint="Of decided claims" />
        <StatCard label="Top category" value={data.most_used_category} icon={CategoryRoundedIcon} accent="sky" />
      </Box>
      <Item>
        <Surface sx={{ p: { xs: 2.25, md: 3 } }}>
          <Typography variant="h6" sx={{ fontSize: "1.05rem", mb: 2 }}>This month vs earlier</Typography>
          <Box sx={{ display: "grid", gap: 2.5, gridTemplateColumns: { xs: "1fr", md: "repeat(3, 1fr)" } }}>
            {[["This month", data.comparison.current_month], ["Last month", data.comparison.previous_month], ["Same month last year", data.comparison.same_month_last_year]].map(([label, p]) => (
              <Box key={label} sx={{ p: 2, borderRadius: 1, bgcolor: "action.hover" }}>
                <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, textTransform: "uppercase" }}>{label}</Typography>
                <Typography variant="h5">{formatCurrencyWhole(p.amount)}</Typography>
                <Typography variant="caption" color="text.secondary">{p.count} claims</Typography>
              </Box>
            ))}
          </Box>
          <Box sx={{ display: "flex", gap: 4, flexWrap: "wrap", mt: 2 }}>
            <Delta pct={data.comparison.mom_pct} label="vs last month (MoM)" />
            <Delta pct={data.comparison.yoy_pct} label="vs same month last year (YoY)" />
          </Box>
        </Surface>
      </Item>
      <Item><Box sx={{ display: "grid", gap: 3, gridTemplateColumns: { xs: "1fr", lg: "2fr 1fr" } }}>
        <ChartCard title="Monthly spend" subtitle={`Last ${months} months · click a month to drill in`}><TrendChart data={data.monthly} height={320} onSelect={(m) => navigate(drillToMonth(role, m.month))} /></ChartCard>
        <ChartCard title="Category split" subtitle="Click a slice to drill in"><CategoryDonut data={data.categories} onSelect={(c) => navigate(`${list}?status=&category=${encodeURIComponent(c.category || c.name)}`)} /></ChartCard>
      </Box></Item>
      <Item><Box sx={{ display: "grid", gap: 3, gridTemplateColumns: { xs: "1fr", md: approver ? "1fr 1fr" : "1fr" } }}>
        <ChartCard title="By status" subtitle="Amount in each stage · click to filter"><RankedBars items={statusItems} onItemClick={(i) => navigate(`${list}?status=${i.key}`)} /></ChartCard>
        {approver && <ChartCard title="Top spenders"><RankedBars colorOffset={1} items={data.top_spenders.map((s) => ({ label: s.employee, value: s.amount, meta: `${s.count} claims` }))} /></ChartCard>}
      </Box></Item>
      {approver && data.departments?.length > 0 && (
        <Item><ChartCard title="By department" subtitle="Click a department to see its expenses"><RankedBars colorOffset={3} items={data.departments.map((d) => ({ label: d.department, value: d.amount, meta: `${d.count} claims` }))} onItemClick={(d) => navigate(`/approvals?status=&department=${encodeURIComponent(d.label)}`)} /></ChartCard></Item>
      )}
      <Item>
        <ChartCard title="Category detail" subtitle="Where the money goes">
          <Box sx={{ display: "grid", gap: 1 }}>
            {data.categories.length === 0 && <Typography color="text.secondary">No data for this period.</Typography>}
            {data.categories.map((c) => (
              <Box key={c.category} sx={{ display: "flex", justifyContent: "space-between", py: 1, borderBottom: 1, borderColor: "divider", "&:last-child": { borderBottom: 0 } }}>
                <Typography sx={{ fontWeight: 600 }}>{c.category} <Typography component="span" variant="caption" color="text.secondary">· {c.count} claims</Typography></Typography>
                <Typography sx={{ fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{formatCurrency(c.amount)}</Typography>
              </Box>
            ))}
          </Box>
        </ChartCard>
      </Item>
      <Typography variant="caption" color="text.secondary" sx={{ textAlign: "center" }}>Total across all statuses: {formatCurrencyWhole(summary.total_amount)}</Typography>
    </Stagger>
  );
}

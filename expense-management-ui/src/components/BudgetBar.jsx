import { Box, Chip, LinearProgress, Typography } from "@mui/material";
import { formatCurrencyWhole } from "../utils/format";

const TONE = { ok: "primary", warning: "warning", over: "error" };
const LABEL = { ok: "On track", warning: "Nearing limit", over: "Over budget" };

export default function BudgetBar({ budget: b, compact = false }) {
  const color = TONE[b.state];
  return (
    <Box>
      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 1, mb: 0.75 }}>
        <Box sx={{ minWidth: 0 }}>
          <Typography noWrap sx={{ fontWeight: 700 }}>{b.name || b.scope_label}</Typography>
          {!compact && <Typography variant="caption" color="text.secondary">{b.name ? b.scope_label : b.scope_type === "ORG" ? "All spending" : b.scope_type.toLowerCase()}{b.category && b.scope_type !== "CATEGORY" ? ` · ${b.category}` : ""}</Typography>}
        </Box>
        <Chip size="small" color={color === "primary" ? "default" : color} variant={color === "primary" ? "outlined" : "filled"} label={LABEL[b.state]} />
      </Box>
      <LinearProgress variant="determinate" value={Math.min(100, b.percent)} color={color} sx={{ height: 10 }} />
      <Box sx={{ display: "flex", justifyContent: "space-between", mt: 0.75 }}>
        <Typography variant="caption" color="text.secondary">{formatCurrencyWhole(b.spent)} of {formatCurrencyWhole(b.amount)} · {b.percent}%</Typography>
        <Typography variant="caption" sx={{ fontWeight: 700 }} color={b.remaining < 0 ? "error.main" : "text.primary"}>
          {b.remaining < 0 ? `${formatCurrencyWhole(-b.remaining)} over` : `${formatCurrencyWhole(b.remaining)} left`}
        </Typography>
      </Box>
    </Box>
  );
}

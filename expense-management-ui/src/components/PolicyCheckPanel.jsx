import { Box, LinearProgress, Typography } from "@mui/material";
import AdminPanelSettingsRoundedIcon from "@mui/icons-material/AdminPanelSettingsRounded";
import VerifiedRoundedIcon from "@mui/icons-material/VerifiedRounded";
import { Alert } from "@mui/material";
import FlagList from "./FlagList";
import Surface from "./Surface";
import { formatCurrency, formatCurrencyWhole } from "../utils/format";

/** Shows policy findings + budget impact for a (prospective) claim. */
export default function PolicyCheckPanel({ check, title = "Policy & budget check" }) {
  if (!check) return null;
  const clean = !check.flags.length;
  return (
    <Surface sx={{ p: 3 }}>
      <Typography variant="h6" sx={{ fontSize: "1.05rem", mb: 1.5 }}>{title}</Typography>
      <Box sx={{ display: "grid", gap: 1.5 }}>
        {clean ? (
          <Alert severity={check.impacts.length ? "success" : "info"} icon={<VerifiedRoundedIcon />} sx={{ py: 0.25 }}>
            {check.impacts.length ? "Within all applicable spending policies and budgets." : "No active budget applies to this expense."}
          </Alert>
        ) : (
          <FlagList flags={check.flags} />
        )}
        {check.blocked && <Alert severity="error">This claim will be rejected automatically on submission.</Alert>}
        {check.needs_admin && (
          <Alert severity="info" icon={<AdminPanelSettingsRoundedIcon />} sx={{ py: 0.25 }}>
            At {formatCurrencyWhole(check.amount_inr)} this needs manager <b>and</b> admin approval (threshold {formatCurrencyWhole(check.admin_threshold)}).
          </Alert>
        )}
        {check.impacts.map((b) => {
          const pct = b.amount ? (b.after / b.amount) * 100 : 0;
          const remainingBefore = b.amount - b.spent;
          return (
            <Box key={b.budget_id}>
              <Box sx={{ display: "flex", justifyContent: "space-between", mb: 0.5 }}>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>{b.label}</Typography>
                <Typography variant="body2" color={b.exceeds ? "error.main" : "text.secondary"} sx={{ fontWeight: 600 }}>
                  {b.exceeds ? `${formatCurrencyWhole(-b.remaining_after)} over after expense` : `${formatCurrencyWhole(b.remaining_after)} budget left after expense`}
                </Typography>
              </Box>
              <LinearProgress variant="determinate" value={Math.min(100, pct)} color={b.exceeds ? "error" : pct >= 80 ? "warning" : "primary"} />
              <Typography variant="caption" color="text.secondary">
                {formatCurrency(b.spent)} spent · {remainingBefore < 0 ? `${formatCurrencyWhole(-remainingBefore)} over before` : `${formatCurrencyWhole(remainingBefore)} available before`} · {formatCurrency(b.after)} of {formatCurrencyWhole(b.amount)} after
              </Typography>
            </Box>
          );
        })}
      </Box>
    </Surface>
  );
}

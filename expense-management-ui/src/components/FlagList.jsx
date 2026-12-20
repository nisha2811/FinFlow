import { Alert, Box, Chip, Tooltip } from "@mui/material";
import { alpha } from "@mui/material/styles";
import GppMaybeRoundedIcon from "@mui/icons-material/GppMaybeRounded";

/** Policy / budget findings shown to approvers and employees. */
export function FlagBadge({ flags = [] }) {
  if (!flags.length) return null;
  const blocked = flags.some((f) => f.severity === "block");
  const color = blocked ? "#E11D48" : "#F59E0B";
  return (
    <Tooltip title={flags.map((f) => f.message).join(" • ")}>
      <Chip size="small" icon={<GppMaybeRoundedIcon sx={{ fontSize: 15, color: `${color} !important` }} />} label={`${flags.length} flag${flags.length > 1 ? "s" : ""}`}
        sx={{ color, bgcolor: alpha(color, 0.12), border: `1px solid ${alpha(color, 0.3)}`, ml: 0.75 }} />
    </Tooltip>
  );
}

export default function FlagList({ flags = [] }) {
  if (!flags.length) return null;
  return (
    <Box sx={{ display: "grid", gap: 1 }}>
      {flags.map((f, i) => (
        <Alert key={i} severity={f.severity === "block" ? "error" : "warning"} icon={<GppMaybeRoundedIcon />} sx={{ py: 0.25 }}>
          {f.message}
        </Alert>
      ))}
    </Box>
  );
}

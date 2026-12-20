import { Avatar, Box, Chip } from "@mui/material";
import { alpha } from "@mui/material/styles";
import AccessTimeRoundedIcon from "@mui/icons-material/AccessTimeRounded";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import CancelRoundedIcon from "@mui/icons-material/CancelRounded";
import EditNoteRoundedIcon from "@mui/icons-material/EditNoteRounded";
import HelpOutlineRoundedIcon from "@mui/icons-material/HelpOutlineRounded";
import PaymentsRoundedIcon from "@mui/icons-material/PaymentsRounded";
import AdminPanelSettingsRoundedIcon from "@mui/icons-material/AdminPanelSettingsRounded";
import { ROLE_LABELS } from "../utils/constants";
import { initials } from "../utils/format";
import { statusColors } from "../theme/tokens";

export const STATUS = {
  DRAFT: { label: "Draft", color: statusColors.DRAFT, Icon: EditNoteRoundedIcon },
  PENDING: { label: "Pending", color: statusColors.PENDING, Icon: AccessTimeRoundedIcon },
  NEEDS_INFO: { label: "Needs info", color: statusColors.NEEDS_INFO, Icon: HelpOutlineRoundedIcon },
  APPROVED: { label: "Approved", color: statusColors.APPROVED, Icon: CheckCircleRoundedIcon },
  PAID: { label: "Paid", color: statusColors.PAID, Icon: PaymentsRoundedIcon },
  REJECTED: { label: "Rejected", color: statusColors.REJECTED, Icon: CancelRoundedIcon },
};

export function StatusChip({ status, awaiting, size = "small" }) {
  const base = STATUS[status] || STATUS.PENDING;
  const adminStage = status === "PENDING" && awaiting === "ADMIN";
  const tone = adminStage ? { label: "Awaiting admin", color: statusColors.AWAITING_ADMIN, Icon: AdminPanelSettingsRoundedIcon } : base;
  return (
    <Chip
      size={size}
      icon={<tone.Icon sx={{ fontSize: 16, color: `${tone.color} !important` }} />}
      label={tone.label}
      sx={{ color: tone.color, bgcolor: alpha(tone.color, 0.12), border: `1px solid ${alpha(tone.color, 0.28)}`, "& .MuiChip-icon": { ml: "6px" } }}
    />
  );
}

const ROLE_COLORS = { ADMIN: "#7C3AED", MANAGER: "#0EA5E9", EMPLOYEE: "#4F46E5" };

export function RoleChip({ role }) {
  const color = ROLE_COLORS[role] || "#64748B";
  return <Chip size="small" label={ROLE_LABELS[role] || role} sx={{ color, bgcolor: alpha(color, 0.12), border: `1px solid ${alpha(color, 0.28)}` }} />;
}

export function ActiveChip({ active }) {
  const color = active ? "#16A34A" : "#94A3B8";
  return (
    <Chip
      size="small"
      label={active ? "Active" : "Inactive"}
      icon={<Box sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: color, ml: "8px !important" }} />}
      sx={{ color, bgcolor: alpha(color, 0.12), border: `1px solid ${alpha(color, 0.28)}` }}
    />
  );
}

const AVATAR_TONES = ["#4F46E5", "#06B6D4", "#0EA5E9", "#F59E0B", "#A855F7", "#F43F5E"];
export function UserAvatar({ name, size = 36, sx }) {
  const tone = AVATAR_TONES[[...(name || "?")].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % AVATAR_TONES.length];
  return (
    <Avatar sx={{ width: size, height: size, fontSize: size * 0.38, fontWeight: 700, color: "#fff", background: `linear-gradient(135deg, ${tone}, ${alpha(tone, 0.7)})`, ...sx }}>
      {initials(name)}
    </Avatar>
  );
}

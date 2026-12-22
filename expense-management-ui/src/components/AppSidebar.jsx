import { Box, Divider, Drawer, IconButton, Tooltip, Typography } from "@mui/material";
import { alpha } from "@mui/material/styles";
import DashboardRoundedIcon from "@mui/icons-material/SpaceDashboardRounded";
import ReceiptLongRoundedIcon from "@mui/icons-material/ReceiptLongRounded";
import AddCircleRoundedIcon from "@mui/icons-material/AddCircleRounded";
import FactCheckRoundedIcon from "@mui/icons-material/FactCheckRounded";
import PeopleAltRoundedIcon from "@mui/icons-material/PeopleAltRounded";
import Groups2RoundedIcon from "@mui/icons-material/Groups2Rounded";
import InsightsRoundedIcon from "@mui/icons-material/InsightsRounded";
import HistoryEduRoundedIcon from "@mui/icons-material/HistoryEduRounded";
import ManageAccountsRoundedIcon from "@mui/icons-material/ManageAccountsRounded";
import LogoutRoundedIcon from "@mui/icons-material/LogoutRounded";
import AccountBalanceWalletRoundedIcon from "@mui/icons-material/AccountBalanceWalletRounded";
import PaymentsRoundedIcon from "@mui/icons-material/PaymentsRounded";
import SettingsRoundedIcon from "@mui/icons-material/SettingsRounded";
import DeleteSweepRoundedIcon from "@mui/icons-material/DeleteSweepRounded";
import ChevronLeftRoundedIcon from "@mui/icons-material/ChevronLeftRounded";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import { motion } from "framer-motion";
import { NavLink, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { layout } from "../theme/tokens";
import { UserAvatar } from "./Chips";
import Logo from "./Logo";
import { ROLE_LABELS } from "../utils/constants";

function menuFor(role) {
  const groups = [
    { label: "Overview", items: [{ label: "Dashboard", icon: DashboardRoundedIcon, to: "/dashboard" }] },
  ];

  if (role === "EMPLOYEE") {
    groups.push({
      label: "My expenses",
      items: [
        { label: "My expenses", icon: ReceiptLongRoundedIcon, to: "/expenses" },
        { label: "New expense", icon: AddCircleRoundedIcon, to: "/create-expense" },
      ],
    });
  }

  if (role === "MANAGER") {
    groups.push({
      label: "Team",
      items: [
        { label: "Approvals", icon: FactCheckRoundedIcon, to: "/approvals" },
        { label: "My team", icon: PeopleAltRoundedIcon, to: "/my-employees" },
        { label: "File for employee", icon: AddCircleRoundedIcon, to: "/create-expense" },
      ],
    });
  }

  if (role === "ADMIN") {
    groups.push({
      label: "Operations",
      items: [
        { label: "Approvals", icon: FactCheckRoundedIcon, to: "/approvals" },
        { label: "File for employee", icon: AddCircleRoundedIcon, to: "/create-expense" },
        { label: "Reimbursements", icon: PaymentsRoundedIcon, to: "/payments" },
      ],
    });
    groups.push({
      label: "People",
      items: [
        { label: "Users", icon: PeopleAltRoundedIcon, to: "/user-management" },
        { label: "Team mapping", icon: Groups2RoundedIcon, to: "/team-assignments" },
      ],
    });
  }

  groups.push({
    label: "Insights",
    items: [
      { label: "Budgets & policies", icon: AccountBalanceWalletRoundedIcon, to: "/budgets" },
      { label: "Analytics", icon: InsightsRoundedIcon, to: "/reports" },
    ],
  });

  if (role === "ADMIN") {
    groups.push({
      label: "Administration",
      items: [
        { label: "Audit log", icon: HistoryEduRoundedIcon, to: "/audit-logs" },
        { label: "Trash", icon: DeleteSweepRoundedIcon, to: "/trash" },
        { label: "Settings", icon: SettingsRoundedIcon, to: "/settings" },
      ],
    });
  }

  groups.push({
    label: "Account",
    items: [{ label: "Profile", icon: ManageAccountsRoundedIcon, to: "/profile" }],
  });

  return groups;
}

function NavItem({ item, collapsed, onNavigate }) {
  const { pathname } = useLocation();
  const active = pathname === item.to || (item.to !== "/dashboard" && pathname.startsWith(item.to + "/"));
  const Icon = item.icon;
  const link = (
    <Box
      component={NavLink}
      to={item.to}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      sx={{
        position: "relative", display: "flex", alignItems: "center", gap: 1.5, px: collapsed ? 0 : 1.75, py: 1.2, mb: 0.5, borderRadius: 1,
        justifyContent: collapsed ? "center" : "flex-start", textDecoration: "none", fontWeight: 600, fontSize: 14.5,
        color: active ? "primary.main" : "text.secondary", transition: "color .2s, background-color .2s",
        "&:hover": { color: "text.primary", bgcolor: "action.hover" },
      }}
    >
      {active && (
        <motion.div layoutId="nav-active" transition={{ type: "spring", stiffness: 420, damping: 36 }} style={{ position: "absolute", inset: 0, borderRadius: 8, zIndex: 0 }}>
          <Box sx={{ width: "100%", height: "100%", borderRadius: 1, bgcolor: (t) => alpha(t.palette.primary.main, 0.12), border: (t) => `1px solid ${alpha(t.palette.primary.main, 0.25)}` }} />
        </motion.div>
      )}
      <Icon sx={{ fontSize: 22, position: "relative", zIndex: 1 }} />
      {!collapsed && <Box component="span" sx={{ position: "relative", zIndex: 1, whiteSpace: "nowrap" }}>{item.label}</Box>}
    </Box>
  );
  return collapsed ? <Tooltip title={item.label} placement="right">{link}</Tooltip> : link;
}

function SidebarBody({ collapsed, onToggle, onNavigate, showToggle }) {
  const { user, role, logout } = useAuth();
  const groups = menuFor(role);
  return (
    <Box sx={{ height: "100%", display: "flex", flexDirection: "column", p: 2 }}>
      <Box sx={{ px: collapsed ? 0 : 0.5, py: 1, mb: 2, display: "flex", flexDirection: collapsed ? "column" : "row", justifyContent: collapsed ? "center" : "space-between", alignItems: "center", gap: 1 }}>
        {showToggle && collapsed && (
          <Tooltip title={collapsed ? "Expand navigation" : "Collapse navigation"} placement="right">
            <IconButton
              onClick={onToggle}
              aria-label={collapsed ? "Expand navigation" : "Collapse navigation"}
              size="small"
              sx={{ flexShrink: 0, border: 1, borderColor: "divider" }}
            >
              {collapsed ? <ChevronRightRoundedIcon fontSize="small" /> : <ChevronLeftRoundedIcon fontSize="small" />}
            </IconButton>
          </Tooltip>
        )}
        <Logo size={collapsed ? 40 : 42} collapsed={collapsed} />
        {showToggle && !collapsed && (
          <Tooltip title="Collapse navigation" placement="right">
            <IconButton onClick={onToggle} aria-label="Collapse navigation" size="small" sx={{ flexShrink: 0, border: 1, borderColor: "divider" }}>
              <ChevronLeftRoundedIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        )}
      </Box>
      <Box component="nav" aria-label="Main" sx={{ flex: 1, overflowY: "auto", overflowX: "hidden", mx: -0.5, px: 0.5 }}>
        {groups.map((group) => (
          <Box key={group.label} sx={{ mb: 1.25 }}>
            {!collapsed && (
              <Typography variant="overline" color="text.disabled" sx={{ display: "block", px: 1.75, mb: 0.5, mt: 1.5, fontSize: 10, lineHeight: 1.5 }}>
                {group.label}
              </Typography>
            )}
            {group.items.map((item) => <NavItem key={item.to} item={item} collapsed={collapsed} onNavigate={onNavigate} />)}
          </Box>
        ))}
      </Box>
      <Divider sx={{ my: 1.5 }} />
      <Box sx={{ display: "flex", alignItems: "center", gap: 1.25, p: collapsed ? 0.5 : 1, justifyContent: collapsed ? "center" : "flex-start" }}>
        <UserAvatar name={user?.name} size={40} />
        {!collapsed && (
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography noWrap sx={{ fontWeight: 700, fontSize: 14 }}>{user?.name}</Typography>
            <Typography noWrap variant="caption" color="text.secondary">{ROLE_LABELS[role]}</Typography>
          </Box>
        )}
        <Tooltip title="Sign out" placement={collapsed ? "right" : "top"}>
          <IconButton aria-label="Sign out" onClick={logout} size="small" sx={{ color: "text.secondary", "&:hover": { color: "error.main", bgcolor: (t) => alpha(t.palette.error.main, 0.1) } }}>
            <LogoutRoundedIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      </Box>
    </Box>
  );
}

export default function AppSidebar({ collapsed, onToggle, mobileOpen, onMobileClose }) {
  const width = collapsed ? layout.sidebarCollapsed : layout.sidebar;
  return (
    <>
      <Box
        component="aside"
        sx={{
          display: { xs: "none", lg: "block" }, position: "fixed", inset: "0 auto 0 0", width, zIndex: 1100,
          transition: "width .3s cubic-bezier(.22,1,.36,1)", borderRight: 1, borderColor: "divider",
          bgcolor: (t) => (t.custom.dark ? "rgba(14,20,44,.84)" : "rgba(255,255,255,.82)"), backdropFilter: "blur(18px)",
        }}
      >
        <SidebarBody collapsed={collapsed} onToggle={onToggle} showToggle />
      </Box>
      <Drawer open={mobileOpen} onClose={onMobileClose} sx={{ display: { lg: "none" } }} slotProps={{ paper: { sx: { width: layout.sidebar, bgcolor: "background.paper", backgroundImage: "none" } } }}>
        <SidebarBody collapsed={false} onNavigate={onMobileClose} />
      </Drawer>
    </>
  );
}

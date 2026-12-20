import { useState } from "react";
import { Box, Divider, IconButton, ListItemIcon, Menu, MenuItem, Typography } from "@mui/material";
import MenuRoundedIcon from "@mui/icons-material/MenuRounded";
import PersonRoundedIcon from "@mui/icons-material/PersonRounded";
import LogoutRoundedIcon from "@mui/icons-material/LogoutRounded";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { layout } from "../theme/tokens";
import { greeting } from "../utils/format";
import { UserAvatar, RoleChip } from "./Chips";
import CalculatorMenu from "./CalculatorMenu";
import NotificationBell from "./NotificationBell";
import ThemeToggle from "./ThemeToggle";

export default function TopBar({ onMenu }) {
  const { user, role, logout } = useAuth();
  const navigate = useNavigate();
  const [anchor, setAnchor] = useState(null);

  return (
    <Box
      component="header"
      sx={{
        position: "sticky", top: 0, zIndex: 1000, height: layout.topbar, px: { xs: 2, md: 4 }, display: "flex", alignItems: "center", gap: 1,
        borderBottom: 1, borderColor: "divider", bgcolor: (t) => (t.custom.dark ? "rgba(11,16,32,.74)" : "rgba(244,246,251,.78)"), backdropFilter: "blur(16px) saturate(160%)",
      }}
    >
      <IconButton aria-label="Open navigation" onClick={onMenu} sx={{ display: { lg: "none" }, mr: 0.5 }}><MenuRoundedIcon /></IconButton>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography noWrap sx={{ fontWeight: 700, fontSize: { xs: 15, md: 17 } }}>{greeting()}, {user?.name?.split(" ")[0]} 👋</Typography>
        <Typography noWrap variant="caption" color="text.secondary" sx={{ display: { xs: "none", sm: "block" } }}>
          {new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}
        </Typography>
      </Box>
      <CalculatorMenu />
      <ThemeToggle />
      <NotificationBell />
      <IconButton onClick={(e) => setAnchor(e.currentTarget)} aria-label="Account menu" sx={{ ml: 0.5, p: 0.5 }}>
        <UserAvatar name={user?.name} size={38} />
      </IconButton>
      <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)} anchorOrigin={{ vertical: "bottom", horizontal: "right" }} transformOrigin={{ vertical: "top", horizontal: "right" }} slotProps={{ paper: { sx: { minWidth: 240 } } }}>
        <Box sx={{ px: 2, py: 1.5 }}>
          <Typography sx={{ fontWeight: 700 }} noWrap>{user?.name}</Typography>
          <Typography variant="body2" color="text.secondary" noWrap sx={{ mb: 1 }}>{user?.email}</Typography>
          <RoleChip role={role} />
        </Box>
        <Divider sx={{ my: 0.5 }} />
        <MenuItem onClick={() => { setAnchor(null); navigate("/profile"); }}><ListItemIcon><PersonRoundedIcon fontSize="small" /></ListItemIcon>My profile</MenuItem>
        <MenuItem onClick={logout} sx={{ color: "error.main" }}><ListItemIcon><LogoutRoundedIcon fontSize="small" color="error" /></ListItemIcon>Sign out</MenuItem>
      </Menu>
    </Box>
  );
}

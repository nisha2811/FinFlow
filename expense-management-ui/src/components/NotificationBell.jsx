import { useCallback, useEffect, useRef, useState } from "react";
import { Badge, Box, Button, IconButton, Popover, Tooltip, Typography } from "@mui/material";
import { alpha } from "@mui/material/styles";
import NotificationsRoundedIcon from "@mui/icons-material/NotificationsRounded";
import NotificationsNoneRoundedIcon from "@mui/icons-material/NotificationsNoneRounded";
import DoneAllRoundedIcon from "@mui/icons-material/DoneAllRounded";
import { useNavigate } from "react-router-dom";
import api from "../api/api";
import { timeAgo } from "../utils/format";
import EmptyState from "./EmptyState";

const POLL_MS = 45000;

export default function NotificationBell() {
  const navigate = useNavigate();
  const [anchor, setAnchor] = useState(null);
  const [state, setState] = useState({ unread_count: 0, data: [] });
  const [ring, setRing] = useState(false);
  const lastCount = useRef(0);

  const load = useCallback(async () => {
    try {
      const { data } = await api.get("/notifications", { params: { limit: 15 } });
      setState(data);
      if (data.unread_count > lastCount.current) { setRing(true); setTimeout(() => setRing(false), 1200); }
      lastCount.current = data.unread_count;
    } catch { /* silent: the bell is non-critical */ }
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(() => document.visibilityState === "visible" && load(), POLL_MS);
    return () => clearInterval(id);
  }, [load]);

  const open = (n) => {
    setAnchor(null);
    if (!n.is_read) api.post(`/notifications/${n.id}/read`).then(load).catch(() => {});
    if (n.link) navigate(n.link);
  };
  const readAll = () => api.post("/notifications/read-all").then(load).catch(() => {});

  return (
    <>
      <Tooltip title="Notifications">
        <IconButton aria-label="Notifications" onClick={(e) => { setAnchor(e.currentTarget); load(); }} sx={{ animation: ring ? "ff-bell 1s ease" : "none", transformOrigin: "top center" }}>
          <Badge badgeContent={state.unread_count} color="error" max={99} sx={{ "& .MuiBadge-badge": { fontWeight: 700 } }}>
            {state.unread_count ? <NotificationsRoundedIcon /> : <NotificationsNoneRoundedIcon />}
          </Badge>
        </IconButton>
      </Tooltip>
      <Popover open={Boolean(anchor)} anchorEl={anchor} onClose={() => setAnchor(null)} anchorOrigin={{ vertical: "bottom", horizontal: "right" }} transformOrigin={{ vertical: "top", horizontal: "right" }} slotProps={{ paper: { sx: { width: { xs: "calc(100vw - 24px)", sm: 400 }, mt: 1, overflow: "hidden" } } }}>
        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", p: 2, borderBottom: 1, borderColor: "divider" }}>
          <Typography variant="h6" sx={{ fontSize: "1.05rem" }}>Notifications</Typography>
          <Button size="small" startIcon={<DoneAllRoundedIcon />} onClick={readAll} disabled={!state.unread_count}>Mark all read</Button>
        </Box>
        <Box sx={{ maxHeight: 420, overflowY: "auto" }}>
          {state.data.length === 0 ? (
            <EmptyState compact icon={NotificationsNoneRoundedIcon} title="You're all caught up" description="New activity will appear here." />
          ) : (
            state.data.map((n) => (
              <Box key={n.id} onClick={() => open(n)} sx={{ display: "flex", gap: 1.5, p: 2, cursor: "pointer", borderBottom: 1, borderColor: "divider", bgcolor: (t) => (n.is_read ? "transparent" : alpha(t.palette.primary.main, 0.06)), transition: "background-color .2s", "&:hover": { bgcolor: "action.hover" }, "&:last-child": { borderBottom: 0 } }}>
                <Box sx={{ width: 8, height: 8, borderRadius: "50%", mt: 0.9, flexShrink: 0, bgcolor: n.is_read ? "transparent" : "primary.main" }} />
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>{n.title}</Typography>
                  {n.message && <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{n.message}</Typography>}
                  <Typography variant="caption" color="text.disabled" sx={{ fontWeight: 600 }}>{timeAgo(n.created_at)}</Typography>
                </Box>
              </Box>
            ))
          )}
        </Box>
      </Popover>
    </>
  );
}

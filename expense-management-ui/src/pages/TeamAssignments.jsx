import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Box, Button, IconButton, LinearProgress, MenuItem, TextField, Tooltip, Typography } from "@mui/material";
import Groups2RoundedIcon from "@mui/icons-material/Groups2Rounded";
import DownloadRoundedIcon from "@mui/icons-material/DownloadRounded";
import LinkOffRoundedIcon from "@mui/icons-material/LinkOffRounded";
import PersonSearchRoundedIcon from "@mui/icons-material/PersonSearchRounded";
import { AnimatePresence, motion } from "framer-motion";
import api from "../api/api";
import { UserAvatar } from "../components/Chips";
import EmptyState from "../components/EmptyState";
import PageHeader from "../components/PageHeader";
import { CardSkeleton } from "../components/Skeletons";
import Surface from "../components/Surface";
import { Item, Stagger } from "../components/motion";
import { useToast } from "../context/ToastContext";
import { getErrorMessage } from "../utils/errors";
import { MAX_TEAM_SIZE } from "../utils/constants";
import { saveBlob } from "../utils/download";

export default function TeamAssignments() {
  const toast = useToast();
  const [users, setUsers] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(null);

  const load = useCallback(async () => {
    try { setUsers((await api.get("/auth/users", { params: { is_active: true } })).data); setError(""); }
    catch (e) { setError(getErrorMessage(e, "Could not load users")); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const { managers, unassigned, teams } = useMemo(() => {
    const list = users || [];
    const mgrs = list.filter((u) => u.role === "MANAGER");
    const emps = list.filter((u) => u.role === "EMPLOYEE");
    return { managers: mgrs, unassigned: emps.filter((e) => !e.manager_id), teams: Object.fromEntries(mgrs.map((m) => [m.id, emps.filter((e) => e.manager_id === m.id)])) };
  }, [users]);

  const assign = async (employee, managerId) => {
    setBusy(employee.id);
    try { await api.put(`/auth/employees/${employee.id}/manager`, { manager_id: managerId }); toast.success(`${employee.name} assigned`); await load(); }
    catch (e) { toast.error(getErrorMessage(e)); }
    finally { setBusy(null); }
  };
  const unassign = async (employee) => {
    setBusy(employee.id);
    try { await api.delete(`/auth/employees/${employee.id}/manager`); toast.success(`${employee.name} unassigned`); await load(); }
    catch (e) { toast.error(getErrorMessage(e)); }
    finally { setBusy(null); }
  };
  const exportXlsx = async () => {
    try { saveBlob((await api.get("/auth/employees/export", { responseType: "blob" })).data, "employees.xlsx"); } catch (e) { toast.error(getErrorMessage(e, "Export failed")); }
  };

  const pick = (employee, label) => (
    <TextField select size="small" label={label} value="" onChange={(e) => assign(employee, e.target.value)} disabled={busy === employee.id} sx={{ minWidth: 170 }}>
      {managers.map((m) => <MenuItem key={m.id} value={m.id} disabled={(teams[m.id]?.length || 0) >= MAX_TEAM_SIZE && employee.manager_id !== m.id}>{m.name} ({teams[m.id]?.length || 0}/{MAX_TEAM_SIZE})</MenuItem>)}
    </TextField>
  );

  return (
    <Stagger sx={{ display: "grid", gap: 3 }}>
      <PageHeader icon={Groups2RoundedIcon} title="Team mapping" subtitle={`Assign employees to managers (up to ${MAX_TEAM_SIZE} per manager).`} actions={<Button variant="outlined" startIcon={<DownloadRoundedIcon />} onClick={exportXlsx}>Export</Button>} />
      {error && <Alert severity="error">{error}</Alert>}
      {!users ? <CardSkeleton /> : (
        <Box sx={{ display: "grid", gap: 3, gridTemplateColumns: { xs: "1fr", xl: "1fr 1.6fr" }, alignItems: "start" }}>
          <Item>
            <Surface sx={{ p: 3 }}>
              <Typography variant="h6" sx={{ fontSize: "1.05rem", mb: 0.5 }}>Unassigned employees</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{unassigned.length ? `${unassigned.length} waiting for a manager` : "Everyone has a manager"}</Typography>
              {unassigned.length === 0 ? <EmptyState compact icon={PersonSearchRoundedIcon} title="All assigned" /> : (
                <Box sx={{ display: "grid", gap: 1.5 }}>
                  <AnimatePresence>
                    {unassigned.map((emp) => (
                      <motion.div key={emp.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 40 }}>
                        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, p: 1.5, borderRadius: 1, border: 1, borderColor: "divider", flexWrap: "wrap" }}>
                          <UserAvatar name={emp.name} />
                          <Box sx={{ flex: 1, minWidth: 140 }}><Typography noWrap sx={{ fontWeight: 600 }}>{emp.name}</Typography><Typography variant="caption" color="text.secondary" noWrap>{emp.email}</Typography></Box>
                          {pick(emp, "Assign to")}
                        </Box>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </Box>
              )}
            </Surface>
          </Item>
          <Box sx={{ display: "grid", gap: 3, gridTemplateColumns: { xs: "1fr", md: "1fr 1fr", xl: "1fr" } }}>
            {managers.length === 0 && <EmptyState icon={Groups2RoundedIcon} title="No managers yet" description="Create a manager in User management first." />}
            {managers.map((m) => {
              const team = teams[m.id] || [];
              return (
                <Item key={m.id}>
                  <Surface sx={{ p: 3 }}>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, mb: 2 }}>
                      <UserAvatar name={m.name} size={44} />
                      <Box sx={{ flex: 1, minWidth: 0 }}><Typography noWrap sx={{ fontWeight: 700 }}>{m.name}</Typography><Typography variant="caption" color="text.secondary" noWrap>{m.email}</Typography></Box>
                      <Typography variant="body2" sx={{ fontWeight: 700 }}>{team.length}/{MAX_TEAM_SIZE}</Typography>
                    </Box>
                    <LinearProgress variant="determinate" value={(team.length / MAX_TEAM_SIZE) * 100} color={team.length >= MAX_TEAM_SIZE ? "warning" : "primary"} sx={{ mb: 2 }} />
                    {team.length === 0 ? <Typography variant="body2" color="text.secondary">No team members yet.</Typography> : team.map((emp) => (
                      <Box key={emp.id} sx={{ display: "flex", alignItems: "center", gap: 1.25, py: 0.75 }}>
                        <UserAvatar name={emp.name} size={30} />
                        <Typography variant="body2" noWrap sx={{ flex: 1, fontWeight: 500 }}>{emp.name}</Typography>
                        <Tooltip title="Remove from team"><span><IconButton size="small" disabled={busy === emp.id} onClick={() => unassign(emp)}><LinkOffRoundedIcon fontSize="small" /></IconButton></span></Tooltip>
                      </Box>
                    ))}
                  </Surface>
                </Item>
              );
            })}
          </Box>
        </Box>
      )}
    </Stagger>
  );
}

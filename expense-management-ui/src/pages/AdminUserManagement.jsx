import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, InputAdornment, MenuItem, Switch, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Tooltip, Typography } from "@mui/material";
import PeopleAltRoundedIcon from "@mui/icons-material/PeopleAltRounded";
import PersonAddRoundedIcon from "@mui/icons-material/PersonAddRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import MarkEmailReadRoundedIcon from "@mui/icons-material/MarkEmailReadRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import AutoFixHighRoundedIcon from "@mui/icons-material/AutoFixHighRounded";
import GroupsRoundedIcon from "@mui/icons-material/GroupsRounded";
import SupervisorAccountRoundedIcon from "@mui/icons-material/SupervisorAccountRounded";
import PersonOffRoundedIcon from "@mui/icons-material/PersonOffRounded";
import api from "../api/api";
import { ActiveChip, RoleChip, UserAvatar } from "../components/Chips";
import ConfirmDialog from "../components/ConfirmDialog";
import EmptyState from "../components/EmptyState";
import PageHeader from "../components/PageHeader";
import PasswordField, { isStrongPassword } from "../components/PasswordField";
import { RowsSkeleton } from "../components/Skeletons";
import StatCard from "../components/StatCard";
import Surface from "../components/Surface";
import { Item, Stagger } from "../components/motion";
import { useToast } from "../context/ToastContext";
import { useDebounce } from "../hooks/useDebounce";
import { getErrorMessage } from "../utils/errors";
import { formatDate, timeAgo } from "../utils/format";

const EMPTY = { name: "", email: "", password: "", role: "EMPLOYEE", department: "", cost_center: "" };

function generatePassword() {
  const pools = ["ABCDEFGHJKLMNPQRSTUVWXYZ", "abcdefghijkmnpqrstuvwxyz", "23456789", "!@#$%^&*?"];
  const all = pools.join("");
  const rand = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n;
  const chars = pools.map((p) => p[rand(p.length)]);
  while (chars.length < 14) chars.push(all[rand(all.length)]);
  return chars.sort(() => rand(3) - 1).join("");
}

export default function AdminUserManagement() {
  const toast = useToast();
  const [users, setUsers] = useState(null);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [role, setRole] = useState("");
  const [state, setState] = useState("");
  const dq = useDebounce(q);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState("");
  const [saving, setSaving] = useState(false);
  const [toggle, setToggle] = useState(null);
  const [edit, setEdit] = useState(null);

  const load = useCallback(async () => {
    try { setUsers((await api.get("/auth/users")).data); setError(""); }
    catch (e) { setError(getErrorMessage(e, "Could not load users")); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const stats = useMemo(() => {
    const list = users || [];
    return { total: list.length, employees: list.filter((u) => u.role === "EMPLOYEE").length, managers: list.filter((u) => u.role === "MANAGER").length, inactive: list.filter((u) => !u.is_active).length };
  }, [users]);

  const visible = useMemo(() => (users || []).filter((u) => {
    const text = dq.trim().toLowerCase();
    return (!text || u.name.toLowerCase().includes(text) || u.email.toLowerCase().includes(text)) && (!role || u.role === role) && (!state || (state === "active") === u.is_active);
  }), [users, dq, role, state]);

  const create = async (e) => {
    e.preventDefault();
    const next = {};
    if (form.name.trim().length < 2) next.name = "Enter a name";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) next.email = "Enter a valid email";
    if (!isStrongPassword(form.password)) next.password = "Password does not meet all requirements";
    setErrors(next);
    setApiError("");
    if (Object.keys(next).length) return;
    setSaving(true);
    try {
      await api.post("/auth/users", { ...form, name: form.name.trim(), email: form.email.trim() });
      toast.success(`${form.name.trim()} was added`);
      setOpen(false);
      setForm(EMPTY);
      load();
    } catch (err) { setApiError(getErrorMessage(err)); }
    finally { setSaving(false); }
  };

  const setStatus = async () => {
    try {
      await api.patch(`/auth/users/${toggle.id}/status`, null, { params: { is_active: !toggle.is_active } });
      toast.success(toggle.is_active ? "User deactivated" : "User reactivated");
      setToggle(null);
      load();
    } catch (err) { toast.error(getErrorMessage(err)); setToggle(null); }
  };

  const sendReset = async (u) => {
    try { await api.post(`/auth/users/${u.id}/send-reset`); toast.success(`Reset link emailed to ${u.email}`); }
    catch (err) { toast.error(getErrorMessage(err)); }
  };

  return (
    <Stagger sx={{ display: "grid", gap: 3 }}>
      <PageHeader icon={PeopleAltRoundedIcon} title="User management" subtitle="Create accounts and control who can access FinFlow." actions={<Button variant="contained" startIcon={<PersonAddRoundedIcon />} onClick={() => { setForm(EMPTY); setErrors({}); setApiError(""); setOpen(true); }}>Add user</Button>} />
      {error && <Alert severity="error">{error}</Alert>}
      <Box sx={{ display: "grid", gap: 2.5, gridTemplateColumns: { xs: "1fr 1fr", lg: "repeat(4, 1fr)" } }}>
        <StatCard label="Total users" value={stats.total} icon={PeopleAltRoundedIcon} accent="brand" />
        <StatCard label="Employees" value={stats.employees} icon={GroupsRoundedIcon} accent="sky" />
        <StatCard label="Managers" value={stats.managers} icon={SupervisorAccountRoundedIcon} accent="indigo" />
        <StatCard label="Inactive" value={stats.inactive} icon={PersonOffRoundedIcon} accent="rose" />
      </Box>
      <Item>
        <Surface>
          <Box sx={{ p: 2, display: "grid", gap: 1.5, gridTemplateColumns: { xs: "1fr 1fr", md: "2fr 1fr 1fr" }, borderBottom: 1, borderColor: "divider" }}>
            <TextField size="small" placeholder="Search name or email…" value={q} onChange={(e) => setQ(e.target.value)} sx={{ gridColumn: { xs: "1 / -1", md: "auto" } }} slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchRoundedIcon fontSize="small" /></InputAdornment> } }} />
            <TextField select size="small" label="Role" value={role} onChange={(e) => setRole(e.target.value)}><MenuItem value="">All roles</MenuItem><MenuItem value="ADMIN">Administrator</MenuItem><MenuItem value="MANAGER">Manager</MenuItem><MenuItem value="EMPLOYEE">Employee</MenuItem></TextField>
            <TextField select size="small" label="Status" value={state} onChange={(e) => setState(e.target.value)}><MenuItem value="">Any status</MenuItem><MenuItem value="active">Active</MenuItem><MenuItem value="inactive">Inactive</MenuItem></TextField>
          </Box>
          {!users ? <RowsSkeleton /> : visible.length === 0 ? <EmptyState icon={PeopleAltRoundedIcon} title="No users match" description="Try a different search or filter." /> : (
            <TableContainer>
              <Table>
                <TableHead><TableRow><TableCell>User</TableCell><TableCell>Role</TableCell><TableCell sx={{ display: { xs: "none", md: "table-cell" } }}>Manager</TableCell><TableCell sx={{ display: { xs: "none", lg: "table-cell" } }}>Department</TableCell><TableCell sx={{ display: { xs: "none", lg: "table-cell" } }}>Last sign-in</TableCell><TableCell>Status</TableCell><TableCell align="right">Actions</TableCell></TableRow></TableHead>
                <TableBody>
                  {visible.map((u) => (
                    <TableRow key={u.id} hover sx={{ opacity: u.is_active ? 1 : 0.6 }}>
                      <TableCell><Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}><UserAvatar name={u.name} /><Box sx={{ minWidth: 0 }}><Typography noWrap sx={{ fontWeight: 600 }}>{u.name}</Typography><Typography variant="caption" color="text.secondary" noWrap>{u.email}</Typography></Box></Box></TableCell>
                      <TableCell><RoleChip role={u.role} /></TableCell>
                      <TableCell sx={{ display: { xs: "none", md: "table-cell" }, color: "text.secondary" }}>{u.manager_name || (u.role === "EMPLOYEE" ? "Unassigned" : "—")}</TableCell>
                      <TableCell sx={{ display: { xs: "none", lg: "table-cell" }, color: "text.secondary" }}>{u.department || "—"}{u.cost_center ? ` · ${u.cost_center}` : ""}</TableCell>
                      <TableCell sx={{ display: { xs: "none", lg: "table-cell" }, color: "text.secondary" }}>{u.last_login_at ? <Tooltip title={formatDate(u.last_login_at)}><span>{timeAgo(u.last_login_at)}</span></Tooltip> : "Never"}</TableCell>
                      <TableCell><ActiveChip active={u.is_active} /></TableCell>
                      <TableCell align="right">
                        {u.role !== "ADMIN" ? (
                          <Box sx={{ display: "inline-flex", alignItems: "center", gap: 0.5 }}>
                            <Tooltip title="Edit details"><IconButton size="small" onClick={() => setEdit({ id: u.id, name: u.name, department: u.department || "", cost_center: u.cost_center || "" })}><EditRoundedIcon fontSize="small" /></IconButton></Tooltip>
                            <Tooltip title="Email password reset link"><span><IconButton size="small" disabled={!u.is_active} onClick={() => sendReset(u)}><MarkEmailReadRoundedIcon fontSize="small" /></IconButton></span></Tooltip>
                            <Tooltip title={u.is_active ? "Deactivate" : "Reactivate"}><Switch size="small" checked={u.is_active} onChange={() => setToggle(u)} slotProps={{ input: { "aria-label": `Toggle ${u.name}` } }} /></Tooltip>
                          </Box>
                        ) : <Typography variant="caption" color="text.disabled">Protected</Typography>}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </Surface>
      </Item>

      <Dialog open={open} onClose={() => !saving && setOpen(false)} fullWidth maxWidth="sm">
        <Box component="form" onSubmit={create} noValidate>
          <DialogTitle sx={{ pb: 0.5 }}>Add a user</DialogTitle>
          <DialogContent sx={{ display: "grid", gap: 2.25, pt: "16px !important" }}>
            {apiError && <Alert severity="error">{apiError}</Alert>}
            <TextField autoFocus label="Full name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} error={!!errors.name} helperText={errors.name} />
            <TextField label="Email address" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} error={!!errors.email} helperText={errors.email} />
            <TextField select label="Role" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} helperText="There is exactly one administrator in FinFlow."><MenuItem value="EMPLOYEE">Employee</MenuItem><MenuItem value="MANAGER">Manager</MenuItem></TextField>
            <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: "1fr 1fr" }}>
              <TextField label="Department (optional)" value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} />
              <TextField label="Cost centre (optional)" value={form.cost_center} onChange={(e) => setForm({ ...form, cost_center: e.target.value })} />
            </Box>
            <PasswordField strength label="Temporary password" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} error={!!errors.password} helperText={errors.password} />
            <Button size="small" startIcon={<AutoFixHighRoundedIcon />} onClick={() => setForm({ ...form, password: generatePassword() })} sx={{ justifySelf: "start" }}>Generate strong password</Button>
          </DialogContent>
          <DialogActions sx={{ p: 3, pt: 1 }}><Button color="inherit" onClick={() => setOpen(false)} disabled={saving}>Cancel</Button><Button type="submit" variant="contained" disabled={saving}>{saving ? "Creating…" : "Create user"}</Button></DialogActions>
        </Box>
      </Dialog>
      <Dialog open={Boolean(edit)} onClose={() => setEdit(null)} fullWidth maxWidth="xs">
        <DialogTitle>Edit user</DialogTitle>
        <DialogContent sx={{ display: "grid", gap: 2, pt: "12px !important" }}>
          <TextField label="Full name" value={edit?.name || ""} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
          <TextField label="Department" value={edit?.department || ""} onChange={(e) => setEdit({ ...edit, department: e.target.value })} />
          <TextField label="Cost centre" value={edit?.cost_center || ""} onChange={(e) => setEdit({ ...edit, cost_center: e.target.value })} />
        </DialogContent>
        <DialogActions sx={{ p: 3, pt: 1 }}>
          <Button color="inherit" onClick={() => setEdit(null)}>Cancel</Button>
          <Button variant="contained" disabled={(edit?.name || "").trim().length < 2} onClick={async () => { try { await api.patch(`/auth/users/${edit.id}`, { name: edit.name, department: edit.department, cost_center: edit.cost_center }); toast.success("User updated"); setEdit(null); load(); } catch (e) { toast.error(getErrorMessage(e)); } }}>Save</Button>
        </DialogActions>
      </Dialog>
      <ConfirmDialog open={Boolean(toggle)} tone={toggle?.is_active ? "error" : "primary"} title={toggle?.is_active ? "Deactivate this user?" : "Reactivate this user?"} message={toggle ? (toggle.is_active ? `${toggle.name} will be signed out and unable to log in.` : `${toggle.name} will be able to sign in again.`) : ""} confirmLabel={toggle?.is_active ? "Deactivate" : "Reactivate"} onClose={() => setToggle(null)} onConfirm={setStatus} />
    </Stagger>
  );
}

import { useEffect, useState } from "react";
import { Alert, Box, Button, MenuItem, Switch, TextField, Typography } from "@mui/material";
import NotificationsActiveRoundedIcon from "@mui/icons-material/NotificationsActiveRounded";
import SwapHorizRoundedIcon from "@mui/icons-material/SwapHorizRounded";
import ManageAccountsRoundedIcon from "@mui/icons-material/ManageAccountsRounded";
import LockRoundedIcon from "@mui/icons-material/LockRounded";
import PersonOffRoundedIcon from "@mui/icons-material/PersonOffRounded";
import api from "../api/api";
import { RoleChip, UserAvatar } from "../components/Chips";
import ConfirmDialog from "../components/ConfirmDialog";
import PageHeader from "../components/PageHeader";
import PasswordField, { isStrongPassword } from "../components/PasswordField";
import Surface from "../components/Surface";
import { Item, Stagger } from "../components/motion";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { getErrorMessage } from "../utils/errors";
import { formatDate } from "../utils/format";

const PREFS = [
  ["email_on_decision", "Decisions on my expenses", "Approved, rejected, info requests and payments"],
  ["email_on_approval_needed", "Approvals waiting for me", "New claims, escalations and final-approval requests (managers & admin)"],
  ["email_on_comment", "Comments", "When someone replies on an expense discussion"],
  ["email_digest", "Daily approvals digest", "A morning summary of what is waiting for your review (managers & admin)"],
  ["email_monthly_report", "Monthly report", "An Excel report of last month's expenses on the 1st"],
];

function Preferences() {
  const toast = useToast();
  const [prefs, setPrefs] = useState(null);
  useEffect(() => { api.get("/auth/preferences").then((r) => setPrefs(r.data)).catch(() => {}); }, []);
  if (!prefs) return null;
  const toggle = async (key, value) => {
    setPrefs((p) => ({ ...p, [key]: value }));
    try { await api.put("/auth/preferences", { [key]: value }); }
    catch (e) { setPrefs((p) => ({ ...p, [key]: !value })); toast.error(getErrorMessage(e)); }
  };
  return (
    <Surface sx={{ p: { xs: 2.5, md: 3.5 } }}>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1.25, mb: 0.5 }}><NotificationsActiveRoundedIcon color="primary" /><Typography variant="h6">Email notifications</Typography></Box>
      <Typography color="text.secondary" sx={{ mb: 2 }}>In-app notifications are always on. Choose which ones also reach your inbox.</Typography>
      {!prefs.email_configured && <Alert severity="info" sx={{ mb: 2 }}>Email delivery isn't configured on this server yet, so these settings take effect once it is.</Alert>}
      {PREFS.map(([key, label, hint]) => (
        <Box key={key} sx={{ display: "flex", alignItems: "center", gap: 2, py: 1.25, borderBottom: 1, borderColor: "divider", "&:last-child": { borderBottom: 0 } }}>
          <Box sx={{ flex: 1 }}><Typography sx={{ fontWeight: 600 }}>{label}</Typography><Typography variant="body2" color="text.secondary">{hint}</Typography></Box>
          <Switch checked={Boolean(prefs[key])} onChange={(e) => toggle(key, e.target.checked)} slotProps={{ input: { "aria-label": label } }} />
        </Box>
      ))}
    </Surface>
  );
}

function Delegation() {
  const toast = useToast();
  const [state, setState] = useState(null);
  const [managers, setManagers] = useState([]);
  const [form, setForm] = useState({ delegate_id: "", until: "" });
  const [busy, setBusy] = useState(false);
  const load = () => api.get("/auth/delegation").then((r) => setState(r.data)).catch(() => {});
  useEffect(() => { load(); api.get("/auth/managers").then((r) => setManagers(r.data)).catch(() => {}); }, []);
  if (!state) return null;
  const save = async (clear) => {
    setBusy(true);
    try {
      const { data } = await api.put("/auth/delegation", clear ? {} : form);
      toast.success(data.message); setForm({ delegate_id: "", until: "" }); await load();
    } catch (e) { toast.error(getErrorMessage(e)); }
    finally { setBusy(false); }
  };
  return (
    <Surface sx={{ p: { xs: 2.5, md: 3.5 } }}>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1.25, mb: 0.5 }}><SwapHorizRoundedIcon color="primary" /><Typography variant="h6">Approval delegation</Typography></Box>
      <Typography color="text.secondary" sx={{ mb: 2.5 }}>Going on leave? Let another manager approve your team's expenses so requests don't stall.</Typography>
      {state.covering.length > 0 && <Alert severity="info" sx={{ mb: 2 }}>You are covering for {state.covering.map((c) => `${c.name} (until ${formatDate(c.until)})`).join(", ")}.</Alert>}
      {state.delegate_id ? (
        <Alert severity="success" action={<Button color="inherit" size="small" disabled={busy} onClick={() => save(true)}>End now</Button>}>
          {state.delegate_name} is approving for you until {formatDate(state.until)}.
        </Alert>
      ) : (
        <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr auto" }, alignItems: "start" }}>
          <TextField select size="small" label="Delegate to" value={form.delegate_id} onChange={(e) => setForm({ ...form, delegate_id: e.target.value })} helperText={managers.length ? " " : "No other managers available"}>
            {managers.map((m) => <MenuItem key={m.id} value={m.id}>{m.name}</MenuItem>)}
          </TextField>
          <TextField size="small" type="date" label="Until" value={form.until} onChange={(e) => setForm({ ...form, until: e.target.value })} slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: new Date().toISOString().slice(0, 10) } }} />
          <Button variant="contained" disabled={busy || !form.delegate_id || !form.until} onClick={() => save(false)}>Delegate</Button>
        </Box>
      )}
    </Surface>
  );
}

export default function Profile() {
  const { user, role, updateUser, logout } = useAuth();
  const toast = useToast();
  const [name, setName] = useState(user.name);
  const [nameError, setNameError] = useState("");
  const [savingName, setSavingName] = useState(false);
  const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  const [pwErrors, setPwErrors] = useState({});
  const [pwApiError, setPwApiError] = useState("");
  const [savingPw, setSavingPw] = useState(false);
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);

  const saveName = async (e) => {
    e.preventDefault();
    if (name.trim().length < 2) return setNameError("Name must be at least 2 characters");
    setNameError("");
    setSavingName(true);
    try {
      const { data } = await api.put("/auth/profile", { name: name.trim() });
      updateUser({ name: data.name });
      toast.success("Profile updated");
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setSavingName(false); }
  };

  const savePassword = async (e) => {
    e.preventDefault();
    const next = {};
    if (!pw.current) next.current = "Enter your current password";
    if (!isStrongPassword(pw.next)) next.next = "Password does not meet all requirements";
    if (pw.confirm !== pw.next) next.confirm = "Passwords do not match";
    setPwErrors(next);
    setPwApiError("");
    if (Object.keys(next).length) return;
    setSavingPw(true);
    try {
      await api.put("/auth/profile", { name: user.name, password: pw.next, current_password: pw.current });
      toast.success("Password changed");
      setPw({ current: "", next: "", confirm: "" });
    } catch (err) { setPwApiError(getErrorMessage(err)); }
    finally { setSavingPw(false); }
  };

  const deactivate = async () => {
    try { await api.delete("/auth/profile"); toast.info("Your account has been deactivated"); logout(); }
    catch (err) { toast.error(getErrorMessage(err)); setConfirmDeactivate(false); }
  };

  return (
    <Stagger sx={{ display: "grid", gap: 3, maxWidth: 820 }}>
      <PageHeader icon={ManageAccountsRoundedIcon} title="My profile" subtitle="Manage your personal details and security." />
      <Item>
        <Surface sx={{ p: { xs: 2.5, md: 3.5 } }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 2.5, mb: 3, flexWrap: "wrap" }}>
            <UserAvatar name={user.name} size={72} />
            <Box>
              <Typography variant="h5">{user.name}</Typography>
              <Typography color="text.secondary" sx={{ mb: 0.75 }}>{user.email}</Typography>
              <RoleChip role={role} />
            </Box>
          </Box>
          <Box component="form" onSubmit={saveName} noValidate sx={{ display: "grid", gap: 2.5, gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" } }}>
            <TextField label="Full name" value={name} onChange={(e) => setName(e.target.value)} error={!!nameError} helperText={nameError} />
            <TextField label="Email" value={user.email} disabled helperText="Email cannot be changed" />
            <Box sx={{ gridColumn: "1 / -1" }}><Button type="submit" variant="contained" disabled={savingName || name.trim() === user.name}>{savingName ? "Saving…" : "Save changes"}</Button></Box>
          </Box>
        </Surface>
      </Item>
      <Item>
        <Surface sx={{ p: { xs: 2.5, md: 3.5 } }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1.25, mb: 0.5 }}><LockRoundedIcon color="primary" /><Typography variant="h6">Change password</Typography></Box>
          <Typography color="text.secondary" sx={{ mb: 3 }}>Use a strong, unique password.</Typography>
          <Box component="form" onSubmit={savePassword} noValidate sx={{ display: "grid", gap: 2.5, maxWidth: 460 }}>
            {pwApiError && <Alert severity="error">{pwApiError}</Alert>}
            <PasswordField label="Current password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} error={!!pwErrors.current} helperText={pwErrors.current} />
            <PasswordField strength label="New password" autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} error={!!pwErrors.next} helperText={pwErrors.next} />
            <PasswordField label="Confirm new password" autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} error={!!pwErrors.confirm} helperText={pwErrors.confirm} />
            <Box><Button type="submit" variant="contained" disabled={savingPw}>{savingPw ? "Updating…" : "Update password"}</Button></Box>
          </Box>
        </Surface>
      </Item>
      <Item><Preferences /></Item>
      {role === "MANAGER" && <Item><Delegation /></Item>}
      {role !== "ADMIN" && (
        <Item>
          <Surface sx={{ p: { xs: 2.5, md: 3.5 }, borderColor: "error.main", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 2, flexWrap: "wrap" }}>
            <Box><Typography variant="h6" color="error">Deactivate account</Typography><Typography color="text.secondary">You will be signed out and won't be able to log in again until an administrator reactivates you.</Typography></Box>
            <Button color="error" variant="outlined" startIcon={<PersonOffRoundedIcon />} onClick={() => setConfirmDeactivate(true)}>Deactivate</Button>
          </Surface>
        </Item>
      )}
      <ConfirmDialog open={confirmDeactivate} tone="error" title="Deactivate your account?" message="You'll be signed out immediately." confirmLabel="Deactivate" onClose={() => setConfirmDeactivate(false)} onConfirm={deactivate} />
    </Stagger>
  );
}

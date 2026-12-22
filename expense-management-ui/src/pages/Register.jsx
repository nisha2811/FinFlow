import { useState } from "react";
import { Alert, Box, Button, CircularProgress, Link as MuiLink, TextField, ToggleButton, Typography } from "@mui/material";
import PersonRoundedIcon from "@mui/icons-material/PersonRounded";
import SupervisorAccountRoundedIcon from "@mui/icons-material/SupervisorAccountRounded";
import { Link, useNavigate } from "react-router-dom";
import api from "../api/api";
import AuthShell from "../components/AuthShell";
import PasswordField, { isStrongPassword } from "../components/PasswordField";
import { useToast } from "../context/ToastContext";
import { getErrorMessage } from "../utils/errors";

const ROLES = [
  { value: "EMPLOYEE", label: "Employee", text: "Submit and track expenses", icon: PersonRoundedIcon },
  { value: "MANAGER", label: "Manager", text: "Review your team's expenses", icon: SupervisorAccountRoundedIcon },
];

export default function Register() {
  const navigate = useNavigate();
  const toast = useToast();
  const [form, setForm] = useState({ name: "", email: "", password: "", confirm: "", role: "EMPLOYEE" });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    const next = {};
    if (form.name.trim().length < 2) next.name = "Enter your full name";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) next.email = "Enter a valid email address";
    if (!isStrongPassword(form.password)) next.password = "Password does not meet all requirements";
    if (form.confirm !== form.password) next.confirm = "Passwords do not match";
    setErrors(next);
    setError("");
    if (Object.keys(next).length) return;

    setLoading(true);
    try {
      await api.post("/auth/register", { name: form.name.trim(), email: form.email.trim(), password: form.password, role: form.role });
      toast.success("Account created — check your email to verify your address before signing in.");
      navigate("/login", { replace: true });
    } catch (err) {
      setError(getErrorMessage(err, "Registration failed"));
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Create your account"
      subtitle="Create your account to submit and track company expenses."
      footer={<Typography color="text.secondary">Already registered? <MuiLink component={Link} to="/login" underline="hover" sx={{ fontWeight: 700 }}>Sign in</MuiLink></Typography>}
    >
      <Box component="form" onSubmit={submit} noValidate sx={{ display: "grid", gap: 2.25 }}>
        {error && <Alert severity="error">{error}</Alert>}
        <Box>
          <Typography variant="subtitle2" sx={{ mb: 1 }}>Choose your account type</Typography>
          <Box role="group" aria-label="Account type" sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 1 }}>
          {ROLES.map(({ value, label, text, icon: Icon }) => {
            const active = form.role === value;
            return (
              <ToggleButton
                key={value}
                value={value}
                selected={active}
                aria-label={label}
                onClick={() => setForm((f) => ({ ...f, role: value }))}
                sx={{
                  minHeight: 86,
                  p: 1.5,
                  display: "flex",
                  justifyContent: "flex-start",
                  gap: 1.25,
                  textAlign: "left",
                  border: "1px solid",
                  borderColor: active ? "primary.main" : "divider",
                  color: "text.primary",
                  "&.Mui-selected": { bgcolor: "action.selected", color: "primary.main" },
                  "&.Mui-selected:hover": { bgcolor: "action.selected" },
                  "&:hover": { borderColor: "primary.main", bgcolor: "action.hover" },
                }}
              >
                <Icon sx={{ color: active ? "primary.main" : "text.secondary", flexShrink: 0 }} />
                <Box>
                  <Typography sx={{ fontWeight: 700, textTransform: "none" }}>{label}</Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ display: "block", textTransform: "none", lineHeight: 1.35 }}>{text}</Typography>
                </Box>
              </ToggleButton>
            );
          })}
          </Box>
        </Box>
        <TextField label="Full name" autoComplete="name" value={form.name} onChange={set("name")} error={!!errors.name} helperText={errors.name} fullWidth />
        <TextField label="Email address" type="email" autoComplete="email" value={form.email} onChange={set("email")} error={!!errors.email} helperText={errors.email} fullWidth />
        <PasswordField strength label="Password" autoComplete="new-password" value={form.password} onChange={set("password")} error={!!errors.password} helperText={errors.password} />
        <PasswordField label="Confirm password" autoComplete="new-password" value={form.confirm} onChange={set("confirm")} error={!!errors.confirm} helperText={errors.confirm} />
        <Button type="submit" variant="contained" size="large" fullWidth disabled={loading} startIcon={loading && <CircularProgress size={18} color="inherit" />}>{loading ? "Creating account…" : "Create account"}</Button>
      </Box>
    </AuthShell>
  );
}

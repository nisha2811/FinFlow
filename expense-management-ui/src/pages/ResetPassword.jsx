import { useState } from "react";
import { Alert, Box, Button, CircularProgress, Link as MuiLink } from "@mui/material";
import { Link, useNavigate, useParams } from "react-router-dom";
import api from "../api/api";
import AuthShell from "../components/AuthShell";
import PasswordField, { isStrongPassword } from "../components/PasswordField";
import { useToast } from "../context/ToastContext";
import { getErrorMessage } from "../utils/errors";

export default function ResetPassword() {
  const { token } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState({});
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const next = {};
    if (!isStrongPassword(password)) next.password = "Password does not meet all requirements";
    if (confirm !== password) next.confirm = "Passwords do not match";
    setErrors(next);
    setError("");
    if (Object.keys(next).length) return;
    setLoading(true);
    try {
      await api.post("/auth/reset-password", { token, password, confirm_password: confirm });
      toast.success("Password updated — please sign in");
      navigate("/login", { replace: true });
    } catch (err) {
      setError(getErrorMessage(err, "Could not reset password"));
      setLoading(false);
    }
  };

  return (
    <AuthShell title="Set a new password" subtitle="Choose a strong password you haven't used before." footer={<MuiLink component={Link} to="/login" underline="hover" sx={{ fontWeight: 700 }}>Back to sign in</MuiLink>}>
      <Box component="form" onSubmit={submit} noValidate sx={{ display: "grid", gap: 2.5 }}>
        {error && <Alert severity="error">{error} <MuiLink component={Link} to="/forgot-password" sx={{ fontWeight: 700 }}>Request a new link</MuiLink></Alert>}
        <PasswordField strength autoFocus label="New password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} error={!!errors.password} helperText={errors.password} />
        <PasswordField label="Confirm new password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} error={!!errors.confirm} helperText={errors.confirm} />
        <Button type="submit" variant="contained" size="large" fullWidth disabled={loading} startIcon={loading && <CircularProgress size={18} color="inherit" />}>{loading ? "Updating…" : "Update password"}</Button>
      </Box>
    </AuthShell>
  );
}

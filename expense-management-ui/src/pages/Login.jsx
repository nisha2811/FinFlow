import { useState } from "react";
import { Alert, Box, Button, CircularProgress, Link as MuiLink, TextField, Typography } from "@mui/material";
import EmailRoundedIcon from "@mui/icons-material/EmailRounded";
import LoginRoundedIcon from "@mui/icons-material/LoginRounded";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import api from "../api/api";
import AuthShell from "../components/AuthShell";
import PasswordField from "../components/PasswordField";
import { useAuth } from "../context/AuthContext";
import { getErrorMessage } from "../utils/errors";

export default function Login() {
  const { login, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState({});
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [verificationSent, setVerificationSent] = useState(false);

  if (isAuthenticated && !loading) return <Navigate to="/dashboard" replace />;

  const submit = async (e) => {
    e.preventDefault();
    const next = {};
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) next.email = "Enter a valid email address";
    if (!password) next.password = "Enter your password";
    setErrors(next);
    setError("");
    setVerificationSent(false);
    if (Object.keys(next).length) return;

    setLoading(true);
    setVerificationSent(false);
    try {
      await login(email, password);
      const from = location.state?.from;
      navigate(from && from !== "/" && !from.startsWith("/login") ? from : "/dashboard", { replace: true });
    } catch (err) {
      setError(getErrorMessage(err, "Unable to sign in. Please try again."));
      setLoading(false);
    }
  };

  const resendVerification = async () => {
    setResending(true);
    try {
      await api.post("/auth/resend-verification", { email: email.trim() });
      setVerificationSent(true);
    } catch (err) {
      setError(getErrorMessage(err, "Could not resend the verification link."));
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to submit expenses, review approvals and track reimbursement."
      footer={<Typography color="text.secondary">New to FinFlow? <MuiLink component={Link} to="/register" underline="hover" sx={{ fontWeight: 700 }}>Create an account</MuiLink></Typography>}
    >
      <Box component="form" onSubmit={submit} noValidate sx={{ display: "grid", gap: 2.5 }}>
        {new URLSearchParams(location.search).get("verified") === "true" && !error && (
          <Alert severity="success" role="status">Email verified successfully. Your account is active — sign in to continue.</Alert>
        )}
        {error && (
          <Alert
            severity={verificationSent ? "success" : "error"}
            role="alert"
            action={/verify your email/i.test(error) && !verificationSent
              ? <Button color="inherit" size="small" onClick={resendVerification} disabled={resending || !email.trim()}>{resending ? "Sending…" : "Resend link"}</Button>
              : undefined}
          >
            {verificationSent ? "If your account needs verification, a fresh link has been sent." : error}
          </Alert>
        )}
        <TextField label="Email address" type="email" autoComplete="username" autoFocus value={email} onChange={(e) => { setEmail(e.target.value); setVerificationSent(false); }} error={!!errors.email} helperText={errors.email} fullWidth slotProps={{ input: { endAdornment: <EmailRoundedIcon fontSize="small" sx={{ color: "text.disabled" }} /> } }} />
        <PasswordField label="Password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} error={!!errors.password} helperText={errors.password} />
        <Box sx={{ textAlign: "right", mt: -1 }}>
          <MuiLink component={Link} to="/forgot-password" underline="hover" sx={{ fontWeight: 600, fontSize: 14 }}>Forgot password?</MuiLink>
        </Box>
        <Button type="submit" variant="contained" size="large" fullWidth disabled={loading} endIcon={loading ? <CircularProgress size={18} color="inherit" /> : <LoginRoundedIcon />}>
          {loading ? "Signing in…" : "Sign in"}
        </Button>
      </Box>
    </AuthShell>
  );
}

import { useState } from "react";
import { Alert, Box, Button, CircularProgress, Link as MuiLink, TextField, Typography } from "@mui/material";
import MarkEmailReadRoundedIcon from "@mui/icons-material/MarkEmailReadRounded";
import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import api from "../api/api";
import AuthShell from "../components/AuthShell";
import { getErrorMessage } from "../utils/errors";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError("Enter a valid email address");
    setError("");
    setLoading(true);
    try {
      await api.post("/auth/forgot-password", { email: email.trim() });
      setSent(true);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const back = <MuiLink component={Link} to="/login" underline="hover" sx={{ fontWeight: 700, display: "inline-flex", alignItems: "center", gap: 0.5 }}><ArrowBackRoundedIcon fontSize="small" /> Back to sign in</MuiLink>;

  return (
    <AuthShell title={sent ? "Check your inbox" : "Forgot your password?"} subtitle={sent ? "If an account exists for that address, a reset link is on its way." : "Enter your email and we'll send you a secure reset link."} footer={back}>
      {sent ? (
        <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 240, damping: 18 }}>
          <Box sx={{ textAlign: "center", py: 3 }}>
            <MarkEmailReadRoundedIcon sx={{ fontSize: 72, color: "primary.main" }} />
            <Typography color="text.secondary" sx={{ mt: 1 }}>The link expires shortly and works only once. Remember to check your spam folder.</Typography>
          </Box>
        </motion.div>
      ) : (
        <Box component="form" onSubmit={submit} noValidate sx={{ display: "grid", gap: 2.5 }}>
          {error && <Alert severity="error">{error}</Alert>}
          <TextField label="Email address" type="email" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} fullWidth />
          <Button type="submit" variant="contained" size="large" fullWidth disabled={loading} startIcon={loading && <CircularProgress size={18} color="inherit" />}>{loading ? "Sending…" : "Send reset link"}</Button>
        </Box>
      )}
    </AuthShell>
  );
}

import { useEffect, useRef, useState } from "react";
import { Alert, Box, Button, CircularProgress, Link as MuiLink, Typography } from "@mui/material";
import { Link, useNavigate, useParams } from "react-router-dom";
import MarkEmailReadRoundedIcon from "@mui/icons-material/MarkEmailReadRounded";
import AuthShell from "../components/AuthShell";
import api from "../api/api";
import { getErrorMessage } from "../utils/errors";

export default function VerifyEmail() {
  const { token } = useParams();
  const navigate = useNavigate();
  const started = useRef(false);
  const [state, setState] = useState({ loading: true, error: "" });

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    api.post("/auth/verify-email", { token })
      .then(() => {
        // The backend marks the account verified. Send the user to the real
        // login route; do not create a session automatically.
        navigate("/login?verified=true", { replace: true });
      })
      .catch((error) => setState({ loading: false, error: getErrorMessage(error, "This verification link is invalid or has expired.") }));
  }, [token, navigate]);

  return (
    <AuthShell
      title={state.loading ? "Verifying your email" : state.error ? "Could not verify email" : "Email verified"}
      subtitle={state.loading ? "Please wait while we confirm your address." : state.error ? "Request a fresh verification link and try again." : "Your account is ready. Sign in to continue."}
      footer={<MuiLink component={Link} to="/login" underline="hover" sx={{ fontWeight: 700 }}>Back to sign in</MuiLink>}
    >
      <Box sx={{ display: "grid", justifyItems: "center", gap: 2, py: 2 }}>
        {state.loading ? <CircularProgress aria-label="Verifying email" /> : state.error ? (
          <Alert severity="error" sx={{ width: "100%" }}>{state.error}</Alert>
        ) : (
          <>
            <MarkEmailReadRoundedIcon color="success" sx={{ fontSize: 64 }} />
            <Typography color="text.secondary" textAlign="center">Thank you for confirming your email address.</Typography>
            <Button fullWidth variant="contained" size="large" onClick={() => navigate("/login", { replace: true })}>Sign in</Button>
          </>
        )}
      </Box>
    </AuthShell>
  );
}

import { Box, Button, Typography } from "@mui/material";
import HomeRoundedIcon from "@mui/icons-material/HomeRounded";
import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import Logo from "../components/Logo";

export default function NotFound() {
  const navigate = useNavigate();
  return (
    <Box sx={{ minHeight: "100vh", display: "grid", placeItems: "center", textAlign: "center", p: 3 }}>
      <Box>
        <Box sx={{ display: "flex", justifyContent: "center", mb: 3 }}><Logo size={52} /></Box>
        <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 200, damping: 14 }}>
          <Typography sx={{ fontFamily: "'Plus Jakarta Sans Variable', sans-serif", fontWeight: 800, fontSize: { xs: "6rem", md: "9rem" }, lineHeight: 1, background: (t) => t.custom.gradients.brandSoft, WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>404</Typography>
        </motion.div>
        <Typography variant="h5" sx={{ mt: 1 }}>This page wandered off</Typography>
        <Typography color="text.secondary" sx={{ mt: 1, mb: 3 }}>The page you're looking for doesn't exist or has moved.</Typography>
        <Button variant="contained" size="large" startIcon={<HomeRoundedIcon />} onClick={() => navigate("/dashboard")}>Back to dashboard</Button>
      </Box>
    </Box>
  );
}

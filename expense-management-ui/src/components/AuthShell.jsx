import { Box, Typography } from "@mui/material";
import { motion } from "framer-motion";
import ShieldRoundedIcon from "@mui/icons-material/ShieldRounded";
import BoltRoundedIcon from "@mui/icons-material/BoltRounded";
import InsightsRoundedIcon from "@mui/icons-material/InsightsRounded";
import TaskAltRoundedIcon from "@mui/icons-material/TaskAltRounded";
import Logo from "./Logo";
import ThemeToggle from "./ThemeToggle";
import { ease } from "../theme/tokens";

const FEATURES = [
  { icon: BoltRoundedIcon, title: "Submit in seconds", text: "Snap a receipt, pick a category, done." },
  { icon: TaskAltRoundedIcon, title: "Clear approvals", text: "Managers review with full context and history." },
  { icon: InsightsRoundedIcon, title: "Live insights", text: "Trends and category breakdowns, always current." },
  { icon: ShieldRoundedIcon, title: "Secure by design", text: "Role-based access and a complete audit trail." },
];

function Orb({ size, top, left, right, bottom, color, delay = 0, duration = 9 }) {
  return <Box sx={{ position: "absolute", width: size, height: size, top, left, right, bottom, borderRadius: "50%", background: color, filter: "blur(70px)", opacity: 0.55, animation: `ff-float ${duration}s ease-in-out ${delay}s infinite`, pointerEvents: "none" }} />;
}

/** Split-screen layout shared by login, register and password recovery. */
export default function AuthShell({ title, subtitle, children, footer }) {
  return (
    <Box sx={{ minHeight: "100vh", display: "grid", gridTemplateColumns: { xs: "1fr", lg: "1.05fr 1fr" } }}>
      <Box sx={{ display: { xs: "none", lg: "flex" }, position: "relative", overflow: "hidden", color: "#fff", flexDirection: "column", justifyContent: "space-between", p: 7, background: "linear-gradient(130deg,#1E1B4B,#3730A3,#2563EB,#3730A3)", backgroundSize: "300% 300%", animation: "ff-gradient 18s ease infinite" }}>
        <Orb size={420} top={-140} left={-120} color="rgba(255,255,255,.35)" />
        <Orb size={360} bottom={-120} right={-80} color="rgba(99,102,241,.7)" delay={1.5} duration={11} />
        <Orb size={220} top="42%" right="18%" color="rgba(6,182,212,.6)" delay={3} duration={8} />
        <Box sx={{ position: "absolute", inset: 0, opacity: 0.12, backgroundImage: "radial-gradient(#fff 1px, transparent 1px)", backgroundSize: "26px 26px" }} />
        <Box sx={{ position: "relative" }}><Logo size={48} light /></Box>
        <Box sx={{ position: "relative", maxWidth: 520 }}>
          <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease }}>
            <Typography variant="h2" sx={{ fontSize: "3.1rem", lineHeight: 1.08, mb: 2 }}>Expenses that move at the speed of your team.</Typography>
            <Typography sx={{ fontSize: "1.1rem", opacity: 0.85, mb: 5 }}>Submit, approve and analyse spending in one beautifully simple workspace.</Typography>
          </motion.div>
          <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 2 }}>
            {FEATURES.map(({ icon: Icon, title: t, text }, i) => (
              <motion.div key={t} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 + i * 0.1, duration: 0.6, ease }}>
                <Box sx={{ p: 2.25, borderRadius: 2, bgcolor: "rgba(255,255,255,.1)", border: "1px solid rgba(255,255,255,.2)", backdropFilter: "blur(12px)", height: "100%" }}>
                  <Icon sx={{ mb: 1 }} />
                  <Typography sx={{ fontWeight: 700, mb: 0.25 }}>{t}</Typography>
                  <Typography variant="body2" sx={{ opacity: 0.8 }}>{text}</Typography>
                </Box>
              </motion.div>
            ))}
          </Box>
        </Box><br/><br/>
        <Typography variant="caption" sx={{ position: "relative", opacity: 0.7 }}>© {new Date().getFullYear()} FinFlow · Expense Management Suite</Typography>
      </Box>

      <Box sx={{ position: "relative", display: "flex", alignItems: "center", justifyContent: "center", p: { xs: 2.5, sm: 5 }, py: { xs: 6, sm: 5 } }}>
        <ThemeToggle sx={{ position: "absolute", top: 16, right: 16 }} />
        <motion.div initial={{ opacity: 0, y: 28, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.6, ease }} style={{ width: "100%", maxWidth: 500 }}>
          <Box sx={{ p: { xs: 2.5, sm: 4.5 }, borderRadius: { xs: 5, sm: 6 }, bgcolor: "background.paper", border: 1, borderColor: "divider", boxShadow: (t) => t.custom.shadow.lg }}>
            <Box sx={{ mb: 3.5, display: { xs: "flex", lg: "none" }, justifyContent: "center" }}><Logo size={46} /></Box>
            <Box sx={{ mb: 3.5 }}>
              <Typography variant="h4" sx={{ mb: 0.75, fontSize: { xs: "1.75rem", sm: "2rem" } }}>{title}</Typography>
              <Typography color="text.secondary">{subtitle}</Typography>
            </Box>
            {children}
            {footer && <Box sx={{ mt: 3, textAlign: "center" }}>{footer}</Box>}
          </Box>
        </motion.div>
      </Box>
    </Box>
  );
}

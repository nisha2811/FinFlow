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
  { icon: BoltRoundedIcon, title: "Submit", text: "Capture the expense and receipt." },
  { icon: TaskAltRoundedIcon, title: "Review", text: "Follow each decision in one place." },
  { icon: InsightsRoundedIcon, title: "Understand", text: "See spending and reimbursement status." },
];

function Orb({ size, top, left, right, bottom, color, delay = 0, duration = 9 }) {
  return <Box sx={{ position: "absolute", width: size, height: size, top, left, right, bottom, borderRadius: "50%", background: color, filter: "blur(70px)", opacity: 0.55, animation: `ff-float ${duration}s ease-in-out ${delay}s infinite`, pointerEvents: "none" }} />;
}

/** Split-screen layout shared by login, register and password recovery. */
export default function AuthShell({ title, subtitle, children, footer }) {
  return (
    <Box sx={{ minHeight: "100vh", display: "grid", gridTemplateColumns: { xs: "1fr", lg: "minmax(0, 1fr) minmax(480px, .82fr)" }, bgcolor: "background.default" }}>
      <Box sx={{ display: { xs: "none", lg: "flex" }, position: "relative", minHeight: "100vh", overflow: "hidden", color: "#fff", flexDirection: "column", justifyContent: "space-between", p: { lg: 6, xl: 8 }, background: (t) => t.custom.gradients.hero }}>
        <Orb size={420} top={-160} left={-140} color="rgba(255,255,255,.28)" />
        <Orb size={320} bottom={-120} right={-100} color="rgba(6,182,212,.34)" delay={1.5} duration={11} />
        <Box sx={{ position: "absolute", inset: 0, opacity: 0.1, backgroundImage: "radial-gradient(#fff 1px, transparent 1px)", backgroundSize: "28px 28px" }} />
        <Box sx={{ position: "relative" }}><Logo size={48} light /></Box>
        <Box sx={{ position: "relative", width: "100%", maxWidth: 620, mx: "auto", py: 6 }}>
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.65, ease }}>
            <Typography variant="overline" sx={{ display: "inline-flex", alignItems: "center", gap: 1, mb: 2, color: "rgba(255,255,255,.8)" }}>
              <ShieldRoundedIcon fontSize="small" /> FINFLOW WORKSPACE
            </Typography>
            <Typography variant="h2" sx={{ maxWidth: 600, fontSize: { lg: "2.8rem", xl: "3.5rem" }, lineHeight: 1.08, mb: 2 }}>
              A clearer way to manage company expenses.
            </Typography>
            <Typography sx={{ maxWidth: 520, fontSize: "1.05rem", lineHeight: 1.75, opacity: 0.82 }}>
              Bring submissions, approvals and reimbursement tracking into one straightforward workflow.
            </Typography>
          </motion.div>
          <Box sx={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 1.5, mt: 5 }}>
            {FEATURES.map(({ icon: Icon, title: featureTitle, text }, i) => (
              <motion.div key={featureTitle} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + i * 0.1, duration: 0.45, ease }}>
                <Box sx={{ height: "100%", p: 2, borderRadius: 1, bgcolor: "rgba(255,255,255,.1)", border: "1px solid rgba(255,255,255,.18)", backdropFilter: "blur(12px)" }}>
                  <Icon sx={{ mb: 1.5 }} />
                  <Typography sx={{ fontWeight: 700, mb: 0.5 }}>{featureTitle}</Typography>
                  <Typography variant="caption" sx={{ display: "block", lineHeight: 1.6, opacity: 0.78 }}>{text}</Typography>
                </Box>
              </motion.div>
            ))}
          </Box>
        </Box>
        <Typography variant="caption" sx={{ position: "relative", opacity: 0.7 }}>© {new Date().getFullYear()} FinFlow · Expense Management</Typography>
      </Box>

      <Box sx={{ position: "relative", display: "flex", alignItems: "center", justifyContent: "center", minHeight: "100vh", p: { xs: 2, sm: 4, lg: 5 }, py: { xs: 7, sm: 8 } }}>
        <ThemeToggle sx={{ position: "absolute", top: 18, right: 18 }} />
        <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease }} style={{ width: "100%", maxWidth: 440 }}>
          <Box sx={{ mb: 3, display: { xs: "flex", lg: "none" }, justifyContent: "center" }}><Logo size={44} /></Box>
          <Box sx={{ p: { xs: 2.5, sm: 4 }, borderRadius: 1, bgcolor: "background.paper", border: 1, borderColor: "divider", boxShadow: (t) => t.custom.shadow.md }}>
            <Box sx={{ mb: 3 }}>
              <Typography variant="overline" color="primary.main" sx={{ fontSize: 10, letterSpacing: ".12em" }}>EXPENSE MANAGEMENT</Typography>
              <Typography variant="h4" sx={{ mt: 0.5, mb: 0.75, fontSize: { xs: "1.7rem", sm: "1.95rem" } }}>{title}</Typography>
              <Typography color="text.secondary" sx={{ lineHeight: 1.65 }}>{subtitle}</Typography>
            </Box>
            {children}
            {footer && <Box sx={{ mt: 3, pt: 2.5, borderTop: 1, borderColor: "divider", textAlign: "center" }}>{footer}</Box>}
          </Box>
        </motion.div>
      </Box>
    </Box>
  );
}

import { Box, Typography } from "@mui/material";
import InboxRoundedIcon from "@mui/icons-material/InboxRounded";
import { motion } from "framer-motion";

export default function EmptyState({ icon: Icon = InboxRoundedIcon, title, description, action, compact = false }) {
  return (
    <Box sx={{ textAlign: "center", py: compact ? 4 : 8, px: 3 }}>
      <motion.div initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 260, damping: 18 }}>
        <Box sx={{ position: "relative", width: 84, height: 84, mx: "auto", mb: 2.5 }}>
          <Box sx={{ position: "absolute", inset: 0, borderRadius: "50%", background: (t) => t.custom.gradients.brand, opacity: 0.14, animation: "ff-pulse-ring 2.6s ease-out infinite" }} />
          <Box sx={{ position: "absolute", inset: 10, borderRadius: "50%", display: "grid", placeItems: "center", bgcolor: "action.hover", color: "primary.main" }}>
            <Icon sx={{ fontSize: 34 }} />
          </Box>
        </Box>
      </motion.div>
      <Typography variant="h6" sx={{ mb: 0.75 }}>{title}</Typography>
      {description && <Typography color="text.secondary" sx={{ maxWidth: 420, mx: "auto", mb: action ? 2.5 : 0 }}>{description}</Typography>}
      {action}
    </Box>
  );
}

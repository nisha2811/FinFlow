import { IconButton, Tooltip } from "@mui/material";
import DarkModeRoundedIcon from "@mui/icons-material/DarkModeRounded";
import LightModeRoundedIcon from "@mui/icons-material/LightModeRounded";
import { AnimatePresence, motion } from "framer-motion";
import { useColorMode } from "../theme/ColorModeProvider";

export default function ThemeToggle({ sx }) {
  const { mode, toggle } = useColorMode();
  const dark = mode === "dark";
  return (
    <Tooltip title={dark ? "Switch to light mode" : "Switch to dark mode"}>
      <IconButton onClick={toggle} aria-label="Toggle colour theme" sx={{ overflow: "hidden", ...sx }}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.span key={mode} initial={{ rotate: -90, scale: 0.4, opacity: 0 }} animate={{ rotate: 0, scale: 1, opacity: 1 }} exit={{ rotate: 90, scale: 0.4, opacity: 0 }} transition={{ duration: 0.22 }} style={{ display: "flex" }}>
            {dark ? <LightModeRoundedIcon /> : <DarkModeRoundedIcon />}
          </motion.span>
        </AnimatePresence>
      </IconButton>
    </Tooltip>
  );
}

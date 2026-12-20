import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import { Box, IconButton, Typography, useTheme } from "@mui/material";
import { AnimatePresence, motion } from "framer-motion";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import ErrorRoundedIcon from "@mui/icons-material/ErrorRounded";
import InfoRoundedIcon from "@mui/icons-material/InfoRounded";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";

const ToastContext = createContext(null);

const KINDS = {
  success: { Icon: CheckCircleRoundedIcon, color: "success.main" },
  error: { Icon: ErrorRoundedIcon, color: "error.main" },
  info: { Icon: InfoRoundedIcon, color: "info.main" },
  warning: { Icon: WarningAmberRoundedIcon, color: "warning.main" },
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const counter = useRef(0);
  const theme = useTheme();

  const dismiss = useCallback((id) => setToasts((list) => list.filter((t) => t.id !== id)), []);

  const push = useCallback(
    (kind, message, duration = 4500) => {
      const id = ++counter.current;
      setToasts((list) => [...list.slice(-3), { id, kind, message }]);
      if (duration) setTimeout(() => dismiss(id), duration);
    },
    [dismiss],
  );

  const api = useMemo(
    () => ({
      success: (m) => push("success", m),
      error: (m) => push("error", m, 6500),
      info: (m) => push("info", m),
      warning: (m) => push("warning", m, 6000),
    }),
    [push],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <Box
        aria-live="polite"
        sx={{ position: "fixed", right: { xs: 12, sm: 24 }, bottom: { xs: 12, sm: 24 }, left: { xs: 12, sm: "auto" }, zIndex: 3000, display: "flex", flexDirection: "column", gap: 1.25, alignItems: "flex-end", pointerEvents: "none" }}
      >
        <AnimatePresence initial={false}>
          {toasts.map(({ id, kind, message }) => {
            const { Icon, color } = KINDS[kind];
            return (
              <motion.div
                key={id}
                layout
                initial={{ opacity: 0, y: 24, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, x: 40, scale: 0.94 }}
                transition={{ type: "spring", stiffness: 420, damping: 32 }}
                style={{ pointerEvents: "auto", width: "100%", maxWidth: 400 }}
              >
                <Box
                  role="status"
                  sx={{ display: "flex", alignItems: "flex-start", gap: 1.5, p: 1.75, pr: 1, borderRadius: 2, ...theme.custom.glass, background: theme.custom.dark ? "rgba(17,24,50,0.96)" : "rgba(255,255,255,0.96)", boxShadow: theme.custom.shadow.lg, borderLeft: "4px solid", borderLeftColor: color }}
                >
                  <Icon sx={{ color, mt: "1px" }} fontSize="small" />
                  <Typography variant="body2" sx={{ flex: 1, fontWeight: 500, lineHeight: 1.5, pt: "1px" }}>{message}</Typography>
                  <IconButton size="small" aria-label="Dismiss" onClick={() => dismiss(id)}><CloseRoundedIcon fontSize="small" /></IconButton>
                </Box>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </Box>
    </ToastContext.Provider>
  );
}

export const useToast = () => {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast must be used inside <ToastProvider>");
  return context;
};

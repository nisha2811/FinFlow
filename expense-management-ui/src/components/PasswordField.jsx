import { useMemo, useState } from "react";
import { Box, IconButton, InputAdornment, TextField, Typography } from "@mui/material";
import VisibilityRoundedIcon from "@mui/icons-material/VisibilityRounded";
import VisibilityOffRoundedIcon from "@mui/icons-material/VisibilityOffRounded";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import CircleOutlinedIcon from "@mui/icons-material/CircleOutlined";
import { motion } from "framer-motion";

export const passwordRules = [
  { key: "len", label: "8+ characters", test: (v) => v.length >= 8 },
  { key: "upper", label: "Uppercase", test: (v) => /[A-Z]/.test(v) },
  { key: "lower", label: "Lowercase", test: (v) => /[a-z]/.test(v) },
  { key: "num", label: "Number", test: (v) => /\d/.test(v) },
  { key: "sym", label: "Symbol", test: (v) => /[^A-Za-z0-9]/.test(v) },
];

export const isStrongPassword = (value) => passwordRules.every((rule) => rule.test(value));

export function PasswordStrength({ value }) {
  const passed = useMemo(() => passwordRules.filter((r) => r.test(value)).length, [value]);
  if (!value) return null;
  const colors = ["#E11D48", "#E11D48", "#F59E0B", "#F59E0B", "#16A34A", "#4F46E5"];
  const labels = ["Too weak", "Too weak", "Weak", "Fair", "Good", "Strong"];
  return (
    <Box sx={{ mt: 1.25 }}>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
        <Box sx={{ flex: 1, height: 6, borderRadius: 1, bgcolor: "action.hover", overflow: "hidden" }}>
          <motion.div
            initial={false}
            animate={{ width: `${(passed / passwordRules.length) * 100}%`, backgroundColor: colors[passed] }}
            transition={{ duration: 0.35 }}
            style={{ height: "100%", borderRadius: 8 }}
          />
        </Box>
        <Typography variant="caption" sx={{ fontWeight: 700, color: colors[passed], minWidth: 54, textAlign: "right" }}>{labels[passed]}</Typography>
      </Box>
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75, mt: 1 }}>
        {passwordRules.map((rule) => {
          const ok = rule.test(value);
          const Icon = ok ? CheckRoundedIcon : CircleOutlinedIcon;
          return (
            <Box key={rule.key} sx={{ display: "inline-flex", alignItems: "center", gap: 0.4, px: 1, py: 0.25, borderRadius: 1, fontSize: 11.5, fontWeight: 600, color: ok ? "success.main" : "text.secondary", bgcolor: "action.hover", transition: "color .2s" }}>
              <Icon sx={{ fontSize: 13 }} /> {rule.label}
            </Box>
          );
        })}
      </Box>
    </Box>
  );
}

export default function PasswordField({ strength = false, value, ...props }) {
  const [show, setShow] = useState(false);
  return (
    <Box>
      <TextField
        fullWidth
        type={show ? "text" : "password"}
        value={value}
        autoComplete={props.autoComplete || "current-password"}
        {...props}
        slotProps={{
          input: {
            endAdornment: (
              <InputAdornment position="end">
                <IconButton edge="end" aria-label={show ? "Hide password" : "Show password"} onClick={() => setShow((s) => !s)} onMouseDown={(e) => e.preventDefault()}>
                  {show ? <VisibilityOffRoundedIcon fontSize="small" /> : <VisibilityRoundedIcon fontSize="small" />}
                </IconButton>
              </InputAdornment>
            ),
          },
        }}
      />
      {strength && <PasswordStrength value={value || ""} />}
    </Box>
  );
}

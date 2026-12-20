import { Box, Typography } from "@mui/material";

export default function Logo({ size = 40, withText = true, light = false, collapsed = false }) {
  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 1.25, minWidth: 0 }}>
      <Box
        sx={{
          width: size, height: size, flexShrink: 0, borderRadius: `${size * 0.3}px`, display: "grid", placeItems: "center",
          bgcolor: light ? "rgba(255,255,255,0.96)" : "background.paper",
          border: (t) => `1px solid ${t.palette.divider}`,
          boxShadow: (t) => t.custom.shadow.sm,
        }}
      >
        <Box component="img" src="/logo.png" alt="FinFlow" sx={{ width: size * 0.7, height: size * 0.7, objectFit: "contain" }} />
      </Box>
      {withText && !collapsed && (
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="h6" sx={{ lineHeight: 1.1, fontSize: size * 0.48, color: light ? "#fff" : "text.primary" }}>
            FinFlow
          </Typography>
          <Typography sx={{ fontSize: 10.5, fontWeight: 600, letterSpacing: "0.12em", textTransform: "uppercase", color: light ? "rgba(255,255,255,.72)" : "text.secondary" }}>
            Expense Suite
          </Typography>
        </Box>
      )}
    </Box>
  );
}

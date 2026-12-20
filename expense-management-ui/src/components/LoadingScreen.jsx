import { Box, Typography } from "@mui/material";
import Logo from "./Logo";

export default function LoadingScreen({ label = "Loading your workspace…" }) {
  return (
    <Box sx={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>
      <Box sx={{ textAlign: "center" }}>
        <Box sx={{ display: "inline-grid", placeItems: "center", position: "relative", mb: 2.5 }}>
          <Box sx={{ position: "absolute", width: 92, height: 92, borderRadius: "50%", border: "3px solid transparent", borderTopColor: "primary.main", borderRightColor: "primary.light", animation: "ff-spin 1s linear infinite" }} />
          <Logo size={60} withText={false} />
        </Box>
        <Typography color="text.secondary" sx={{ fontWeight: 500 }}>{label}</Typography>
      </Box>
    </Box>
  );
}

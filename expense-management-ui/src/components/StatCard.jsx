import { Box, Typography } from "@mui/material";
import { alpha } from "@mui/material/styles";
import AnimatedNumber from "./AnimatedNumber";
import Surface from "./Surface";
import { fadeUp, MotionBox } from "./motion";
import { formatCurrencyWhole } from "../utils/format";

const ACCENTS = {
  brand: { gradient: "brand", color: "#4F46E5" },
  indigo: { gradient: "brandSoft", color: "#6366F1" },
  cyan: { gradient: "accent", color: "#06B6D4" },
  emerald: { gradient: "emerald", color: "#10B981" },
  amber: { gradient: "amber", color: "#F59E0B" },
  rose: { gradient: "rose", color: "#F43F5E" },
  sky: { gradient: "sky", color: "#0EA5E9" },
};

export default function StatCard({ label, value, icon: Icon, accent = "brand", currency = false, format, hint, onClick }) {
  const tone = ACCENTS[accent] || ACCENTS.brand;
  const formatter = format || (currency ? formatCurrencyWhole : undefined);
  const numeric = typeof value === "number";

  return (
    <MotionBox variants={fadeUp} sx={{ height: "100%" }}>
      <Surface
        interactive={Boolean(onClick)}
        onClick={onClick}
        sx={{ p: { xs: 2.25, md: 2.75 }, height: "100%", position: "relative", overflow: "hidden" }}
      >
        <Box
          sx={{ position: "absolute", top: -34, right: -34, width: 120, height: 120, borderRadius: "50%", background: alpha(tone.color, 0.12), filter: "blur(2px)" }}
        />
        <Box sx={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", position: "relative" }}>
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="overline" color="text.secondary" sx={{ display: "block", lineHeight: 1.4 }}>{label}</Typography>
            <Typography variant="h4" sx={{ mt: 0.75, fontSize: { xs: "1.6rem", md: "1.95rem" }, fontVariantNumeric: "tabular-nums" }}>
              {numeric ? <AnimatedNumber value={value} format={formatter} /> : value}
            </Typography>
            {hint && <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5, fontWeight: 500 }}>{hint}</Typography>}
          </Box>
          {Icon && (
            <Box sx={{ width: 44, height: 44, borderRadius: 1, display: "grid", placeItems: "center", color: "#fff", flexShrink: 0, background: (t) => t.custom.gradients[tone.gradient], boxShadow: `0 10px 18px -8px ${alpha(tone.color, 0.8)}` }}>
              <Icon fontSize="small" />
            </Box>
          )}
        </Box>
      </Surface>
    </MotionBox>
  );
}

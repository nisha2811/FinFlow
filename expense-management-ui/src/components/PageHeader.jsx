import { Box, Breadcrumbs, Link as MuiLink, Typography } from "@mui/material";
import NavigateNextRoundedIcon from "@mui/icons-material/NavigateNextRounded";
import { Link } from "react-router-dom";
import { MotionBox, fadeUp } from "./motion";

export default function PageHeader({ title, subtitle, actions, crumbs = [], icon: Icon }) {
  return (
    <MotionBox variants={fadeUp} initial="hidden" animate="show" sx={{ mb: { xs: 3, md: 4 } }}>
      {crumbs.length > 0 && (
        <Breadcrumbs separator={<NavigateNextRoundedIcon sx={{ fontSize: 16 }} />} sx={{ mb: 1, fontSize: 13 }}>
          {crumbs.map((crumb, index) =>
            crumb.to ? (
              <MuiLink key={index} component={Link} to={crumb.to} underline="hover" color="text.secondary" sx={{ fontSize: 13, fontWeight: 500 }}>
                {crumb.label}
              </MuiLink>
            ) : (
              <Typography key={index} sx={{ fontSize: 13, fontWeight: 600 }} color="text.primary">{crumb.label}</Typography>
            ),
          )}
        </Breadcrumbs>
      )}
      <Box sx={{ display: "flex", alignItems: { xs: "flex-start", md: "center" }, justifyContent: "space-between", gap: 2, flexWrap: "wrap" }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 2, minWidth: 0 }}>
          {Icon && (
            <Box sx={{ width: 48, height: 48, borderRadius: 3.5, display: { xs: "none", sm: "grid" }, placeItems: "center", color: "#fff", background: (t) => t.custom.gradients.brand, boxShadow: (t) => `0 10px 20px -8px ${t.palette.primary.main}` }}>
              <Icon />
            </Box>
          )}
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="h4" sx={{ fontSize: { xs: "1.55rem", md: "2rem" }, lineHeight: 1.15 }}>{title}</Typography>
            {subtitle && <Typography color="text.secondary" sx={{ mt: 0.5, maxWidth: 640 }}>{subtitle}</Typography>}
          </Box>
        </Box>
        {actions && <Box sx={{ display: "flex", gap: 1.25, flexWrap: "wrap", alignItems: "center" }}>{actions}</Box>}
      </Box>
    </MotionBox>
  );
}

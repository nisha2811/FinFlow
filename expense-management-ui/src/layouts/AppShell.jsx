import { useEffect, useState } from "react";
import { Box } from "@mui/material";
import { AnimatePresence, motion } from "framer-motion";
import { Outlet, useLocation } from "react-router-dom";
import AppSidebar from "../components/AppSidebar";
import TopBar from "../components/TopBar";
import { layout } from "../theme/tokens";

const KEY = "finflow-sidebar-collapsed";

export default function AppShell() {
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(KEY) === "1");
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  useEffect(() => { localStorage.setItem(KEY, collapsed ? "1" : "0"); }, [collapsed]);
  useEffect(() => { window.scrollTo({ top: 0 }); }, [location.pathname]);

  return (
    <Box sx={{ minHeight: "100vh" }}>
      <AppSidebar collapsed={collapsed} onToggle={() => setCollapsed((c) => !c)} mobileOpen={mobileOpen} onMobileClose={() => setMobileOpen(false)} />
      <Box sx={{ ml: { xs: 0, lg: `${collapsed ? layout.sidebarCollapsed : layout.sidebar}px` }, transition: "margin .3s cubic-bezier(.22,1,.36,1)", minWidth: 0 }}>
        <TopBar onMenu={() => setMobileOpen(true)} />
        <Box component="main" sx={{ p: { xs: 2, sm: 3, md: 4 }, maxWidth: 1480, mx: "auto" }}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={location.pathname} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}>
              <Outlet />
            </motion.div>
          </AnimatePresence>
        </Box>
      </Box>
    </Box>
  );
}

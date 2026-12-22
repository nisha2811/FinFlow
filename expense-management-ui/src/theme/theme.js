import { alpha, createTheme } from "@mui/material/styles";
import { accent, brand, gradients, semantic } from "./tokens";

const display = '"Plus Jakarta Sans Variable", "Inter Variable", system-ui, sans-serif';
const body = '"Inter Variable", system-ui, -apple-system, "Segoe UI", sans-serif';

export function buildTheme(mode) {
  const dark = mode === "dark";

  const text = dark
    ? { primary: "#E8ECFA", secondary: "#97A3C4", disabled: "#5E6A8C" }
    : { primary: "#10172E", secondary: "#58637F", disabled: "#9AA3BC" };
  const divider = dark ? "rgba(148,163,200,0.15)" : "rgba(16,23,46,0.09)";
  const paper = dark ? "#111832" : "#FFFFFF";
  const background = dark ? "#0B1020" : "#F4F6FB";
  const primaryMain = dark ? brand[400] : brand[600];

  const shadow = dark
    ? {
        sm: "0 1px 2px rgba(0,0,0,.4)",
        md: "0 8px 24px -8px rgba(0,0,0,.55)",
        lg: "0 24px 48px -16px rgba(0,0,0,.65)",
      }
    : {
        sm: "0 1px 2px rgba(16,23,46,.05)",
        md: "0 8px 24px -10px rgba(16,23,46,.14)",
        lg: "0 24px 48px -20px rgba(16,23,46,.22)",
      };

  return createTheme({
    palette: {
      mode,
      primary: { main: primaryMain, light: brand[300], dark: brand[800], contrastText: dark ? "#10112E" : "#FFFFFF" },
      secondary: { main: dark ? accent.dark : accent.light, contrastText: "#FFFFFF" },
      success: { main: dark ? "#34D399" : semantic.success },
      warning: { main: semantic.warning },
      error: { main: dark ? "#FB7185" : semantic.error },
      info: { main: semantic.info },
      text,
      divider,
      background: { default: background, paper },
    },
    shape: { borderRadius: 8 },
    typography: {
      fontFamily: body,
      h1: { fontFamily: display, fontWeight: 800, letterSpacing: "-0.03em" },
      h2: { fontFamily: display, fontWeight: 800, letterSpacing: "-0.03em" },
      h3: { fontFamily: display, fontWeight: 800, letterSpacing: "-0.025em" },
      h4: { fontFamily: display, fontWeight: 800, letterSpacing: "-0.025em" },
      h5: { fontFamily: display, fontWeight: 700, letterSpacing: "-0.02em" },
      h6: { fontFamily: display, fontWeight: 700, letterSpacing: "-0.01em" },
      subtitle1: { fontWeight: 600 },
      subtitle2: { fontWeight: 600 },
      button: { fontWeight: 600, textTransform: "none", letterSpacing: 0 },
      overline: { fontWeight: 700, letterSpacing: "0.08em" },
    },
    custom: {
      gradients,
      shadow,
      dark,
      glass: {
        background: dark ? "rgba(17,24,50,0.74)" : "rgba(255,255,255,0.8)",
        border: `1px solid ${divider}`,
        backdropFilter: "blur(16px) saturate(160%)",
      },
      surfaceAlt: dark ? "rgba(148,163,200,0.08)" : "rgba(16,23,46,0.035)",
      ring: `0 0 0 4px ${alpha(primaryMain, dark ? 0.22 : 0.16)}`,
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: { body: { backgroundColor: background } },
      },
      MuiPaper: {
        defaultProps: { elevation: 0 },
        styleOverrides: {
          root: { backgroundImage: "none" },
          rounded: { borderRadius: 8 },
        },
      },
      MuiCard: {
        styleOverrides: {
          root: {
            border: `1px solid ${divider}`,
            borderRadius: 8,
            boxShadow: shadow.sm,
            backgroundColor: paper,
            transition: "border-color .2s ease, box-shadow .2s ease",
          },
        },
      },
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: {
          root: {
            borderRadius: 8,
            padding: "9px 18px",
            transition: "transform .18s ease, box-shadow .18s ease, background-color .18s ease, border-color .18s ease",
            "&:active": { transform: "scale(0.98)" },
          },
          sizeLarge: { padding: "13px 24px", fontSize: "0.95rem", borderRadius: 8 },
          sizeSmall: { padding: "5px 12px", borderRadius: 8 },
          containedPrimary: {
            background: gradients.brand,
            color: "#fff",
            boxShadow: `0 8px 20px -8px ${alpha(brand[600], 0.55)}`,
            "&:hover": {
              background: gradients.brand,
              filter: "brightness(1.08)",
              transform: "translateY(-1px)",
              boxShadow: `0 12px 24px -8px ${alpha(brand[600], 0.6)}`,
            },
            "&.Mui-disabled": { background: dark ? "rgba(148,163,200,.16)" : "rgba(16,23,46,.08)", color: text.disabled, boxShadow: "none" },
          },
          containedError: { "&:hover": { transform: "translateY(-1px)" } },
          outlined: { borderColor: divider, "&:hover": { borderColor: alpha(primaryMain, 0.6), backgroundColor: alpha(primaryMain, 0.06) } },
          text: { "&:hover": { backgroundColor: alpha(primaryMain, 0.08) } },
        },
      },
      MuiIconButton: {
        styleOverrides: { root: { transition: "all .18s ease", "&:hover": { backgroundColor: alpha(primaryMain, 0.1) } } },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            borderRadius: 8,
            backgroundColor: dark ? "rgba(148,163,200,0.06)" : "rgba(16,23,46,0.02)",
            transition: "box-shadow .18s ease, background-color .18s ease",
            "& fieldset": { borderColor: divider, transition: "border-color .18s ease" },
            "&:hover fieldset": { borderColor: alpha(primaryMain, 0.5) },
            "&.Mui-focused": { backgroundColor: paper, boxShadow: `0 0 0 4px ${alpha(primaryMain, dark ? 0.22 : 0.14)}` },
            "&.Mui-focused fieldset": { borderColor: primaryMain, borderWidth: 1.5 },
          },
          input: { padding: "13px 14px" },
        },
      },
      MuiInputLabel: { styleOverrides: { root: { fontWeight: 500 } } },
      MuiChip: {
        styleOverrides: { root: { fontWeight: 600, borderRadius: 8 }, sizeSmall: { height: 24, fontSize: "0.72rem" } },
      },
      MuiDialog: {
        styleOverrides: {
          paper: { borderRadius: 8, border: `1px solid ${divider}`, boxShadow: shadow.lg },
          root: { "& .MuiBackdrop-root": { backgroundColor: dark ? "rgba(4,6,20,.72)" : "rgba(16,23,46,.38)", backdropFilter: "blur(6px)" } },
        },
      },
      MuiMenu: {
        styleOverrides: { paper: { borderRadius: 8, border: `1px solid ${divider}`, boxShadow: shadow.lg, marginTop: 8 } },
      },
      MuiPopover: { styleOverrides: { paper: { borderRadius: 8, border: `1px solid ${divider}`, boxShadow: shadow.lg } } },
      MuiMenuItem: { styleOverrides: { root: { borderRadius: 8, margin: "2px 6px", fontSize: "0.9rem" } } },
      MuiTooltip: {
        styleOverrides: {
          tooltip: { borderRadius: 8, backgroundColor: dark ? "#E8ECFA" : "#10172E", color: dark ? "#0B1020" : "#fff", fontWeight: 600, fontSize: "0.75rem", padding: "6px 10px" },
          arrow: { color: dark ? "#E8ECFA" : "#10172E" },
        },
      },
      MuiTableCell: {
        styleOverrides: {
          root: { borderBottom: `1px solid ${divider}`, padding: "14px 16px" },
          head: { fontWeight: 700, fontSize: "0.72rem", letterSpacing: "0.06em", textTransform: "uppercase", color: text.secondary, backgroundColor: "transparent", whiteSpace: "nowrap" },
        },
      },
      MuiTableRow: { styleOverrides: { root: { "&:last-child td": { borderBottom: 0 } } } },
      MuiTab: { styleOverrides: { root: { fontWeight: 600, minHeight: 44, textTransform: "none" } } },
      MuiTabs: { styleOverrides: { indicator: { height: 3, borderRadius: 3, background: gradients.brand } } },
      MuiLinearProgress: { styleOverrides: { root: { borderRadius: 4, height: 8, backgroundColor: dark ? "rgba(148,163,200,.15)" : "rgba(16,23,46,.07)" }, bar: { borderRadius: 4 } } },
      MuiSwitch: {
        styleOverrides: { switchBase: { "&.Mui-checked + .MuiSwitch-track": { opacity: 1, backgroundColor: primaryMain } } },
      },
      MuiAlert: { styleOverrides: { root: { borderRadius: 8, alignItems: "center" } } },
      MuiSkeleton: { defaultProps: { animation: "wave" } },
      MuiToggleButton: { styleOverrides: { root: { textTransform: "none", fontWeight: 600, borderRadius: 8 } } },
      MuiPaginationItem: { styleOverrides: { root: { borderRadius: 8 } } },
    },
  });
}

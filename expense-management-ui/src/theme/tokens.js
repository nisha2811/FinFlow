// Single source of truth for the FinFlow visual language.
// Finance-friendly indigo/blue (trust, clarity) with cyan as the accent. Emerald/amber/rose are reserved for status meaning.

export const brand = {
  50: "#EEF2FF",
  100: "#E0E7FF",
  200: "#C7D2FE",
  300: "#A5B4FC",
  400: "#818CF8",
  500: "#6366F1",
  600: "#4F46E5",
  700: "#4338CA",
  800: "#3730A3",
  900: "#312E81",
};

export const accent = { light: "#0891B2", main: "#06B6D4", dark: "#22D3EE" };

export const semantic = {
  success: "#16A34A",
  warning: "#F59E0B",
  error: "#E11D48",
  info: "#0EA5E9",
};

export const chartColors = ["#4F46E5", "#06B6D4", "#F59E0B", "#F43F5E", "#10B981", "#A855F7", "#0EA5E9", "#64748B"];

export const gradients = {
  brand: "linear-gradient(135deg, #4F46E5 0%, #2563EB 100%)",
  brandSoft: "linear-gradient(135deg, #818CF8 0%, #4338CA 100%)",
  hero: "linear-gradient(135deg, #1E1B4B 0%, #3730A3 45%, #2563EB 100%)",
  accent: "linear-gradient(135deg, #06B6D4 0%, #0EA5E9 100%)",
  amber: "linear-gradient(135deg, #F59E0B 0%, #F97316 100%)",
  rose: "linear-gradient(135deg, #F43F5E 0%, #E11D48 100%)",
  sky: "linear-gradient(135deg, #0EA5E9 0%, #2563EB 100%)",
  emerald: "linear-gradient(135deg, #10B981 0%, #059669 100%)",
};

// One palette for every place a claim status is shown (chips, charts, timeline).
export const statusColors = {
  DRAFT: "#64748B",
  PENDING: "#F59E0B",
  NEEDS_INFO: "#0EA5E9",
  AWAITING_ADMIN: "#7C3AED",
  APPROVED: "#16A34A",
  PAID: "#0D9488",
  REJECTED: "#E11D48",
};

export const layout = { sidebar: 272, sidebarCollapsed: 84, topbar: 72 };

export const ease = [0.22, 1, 0.36, 1];

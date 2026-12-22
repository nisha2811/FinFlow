import { useId } from "react";
import { Box, Typography, useTheme } from "@mui/material";
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import Surface from "./Surface";
import EmptyState from "./EmptyState";
import BarChartRoundedIcon from "@mui/icons-material/BarChartRounded";
import { chartColors } from "../theme/tokens";
import { formatCompact, formatCurrency, formatCurrencyWhole } from "../utils/format";

export function ChartCard({ title, subtitle, action, children, sx, minHeight }) {
  return (
    <Surface sx={{ p: { xs: 2.25, md: 3 }, height: "100%", display: "flex", flexDirection: "column", ...sx }}>
      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 2, mb: 2 }}>
        <Box>
          <Typography variant="h6" sx={{ fontSize: "1.05rem" }}>{title}</Typography>
          {subtitle && <Typography variant="body2" color="text.secondary">{subtitle}</Typography>}
        </Box>
        {action}
      </Box>
      <Box sx={{ flex: 1, minHeight }}>{children}</Box>
    </Surface>
  );
}

function TooltipCard({ active, payload, label, valueLabel = "Amount" }) {
  const theme = useTheme();
  if (!active || !payload?.length) return null;
  return (
    <Box sx={{ ...theme.custom.glass, background: theme.custom.dark ? "rgba(17,24,50,.97)" : "rgba(255,255,255,.97)", borderRadius: 1, p: 1.5, boxShadow: theme.custom.shadow.lg, minWidth: 140 }}>
      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>{label ?? payload[0].name}</Typography>
      {payload.map((entry) => (
        <Box key={entry.dataKey || entry.name} sx={{ display: "flex", alignItems: "center", gap: 1, mt: 0.25 }}>
          <Box sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: entry.color || entry.payload?.fill }} />
          <Typography variant="body2" sx={{ fontWeight: 700 }}>{formatCurrency(entry.value)}</Typography>
          <Typography variant="caption" color="text.secondary">{entry.name === "amount" ? valueLabel : entry.name}</Typography>
        </Box>
      ))}
    </Box>
  );
}

export function TrendChart({ data = [], height = 290, onSelect }) {
  const theme = useTheme();
  const uid = useId().replace(/:/g, "");
  const hasData = data.some((d) => d.amount > 0);
  if (!hasData) return <EmptyState compact icon={BarChartRoundedIcon} title="No spending yet" description="Submitted expenses will show up here as a monthly trend." />;
  const axis = theme.palette.text.secondary;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }} style={onSelect ? { cursor: "pointer" } : undefined} onClick={(e) => { const p = e?.activePayload?.[0]?.payload; if (p && onSelect) onSelect(p); }}>
        <defs>
          <linearGradient id={`${uid}-a`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={chartColors[0]} stopOpacity={0.45} />
            <stop offset="100%" stopColor={chartColors[0]} stopOpacity={0} />
          </linearGradient>
          <linearGradient id={`${uid}-b`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={chartColors[1]} stopOpacity={0.3} />
            <stop offset="100%" stopColor={chartColors[1]} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke={theme.palette.divider} strokeDasharray="4 6" />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: axis, fontSize: 12 }} dy={6} />
        <YAxis tickLine={false} axisLine={false} tick={{ fill: axis, fontSize: 12 }} tickFormatter={formatCompact} width={56} />
        <Tooltip content={<TooltipCard />} cursor={{ stroke: chartColors[0], strokeDasharray: "4 4" }} />
        <Area type="monotone" dataKey="amount" name="Submitted" stroke={chartColors[0]} strokeWidth={3} fill={`url(#${uid}-a)`} animationDuration={1200} dot={false} activeDot={{ r: 6, strokeWidth: 3, stroke: theme.palette.background.paper }} />
        <Area type="monotone" dataKey="approved" name="Approved" stroke={chartColors[1]} strokeWidth={2.5} fill={`url(#${uid}-b)`} animationDuration={1400} dot={false} activeDot={{ r: 5, strokeWidth: 3, stroke: theme.palette.background.paper }} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function CategoryDonut({ data = [], height = 230, onSelect }) {
  const total = data.reduce((sum, d) => sum + d.amount, 0);
  if (!total) return <EmptyState compact icon={BarChartRoundedIcon} title="No categories yet" description="Category split appears after the first expense." />;
  return (
    <Box>
      <Box sx={{ position: "relative", height }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="amount" nameKey="category" innerRadius="64%" outerRadius="92%" paddingAngle={3} cornerRadius={6} stroke="none" animationDuration={1100} style={onSelect ? { cursor: "pointer" } : undefined} onClick={(entry) => onSelect && onSelect(entry)}>
              {data.map((entry, index) => <Cell key={entry.category} fill={chartColors[index % chartColors.length]} />)}
            </Pie>
            <Tooltip content={<TooltipCard />} />
          </PieChart>
        </ResponsiveContainer>
        <Box sx={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", pointerEvents: "none", textAlign: "center" }}>
          <Box>
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>Total</Typography>
            <Typography variant="h6" sx={{ fontSize: "1.2rem" }}>{formatCurrencyWhole(total)}</Typography>
          </Box>
        </Box>
      </Box>
      <Box sx={{ display: "grid", gap: 0.9, mt: 2 }}>
        {data.slice(0, 6).map((entry, index) => (
          <Box key={entry.category} sx={{ display: "flex", alignItems: "center", gap: 1.25 }}>
            <Box sx={{ width: 10, height: 10, borderRadius: 1, bgcolor: chartColors[index % chartColors.length] }} />
            <Typography variant="body2" sx={{ flex: 1, fontWeight: 500 }}>{entry.category}</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ fontVariantNumeric: "tabular-nums" }}>{Math.round((entry.amount / total) * 100)}%</Typography>
          </Box>
        ))}
      </Box>
    </Box>
  );
}

/** Horizontal ranked bars (top spenders, status split ...). */
export function RankedBars({ items = [], valueFormat = formatCurrencyWhole, colorOffset = 0, onItemClick }) {
  const max = Math.max(...items.map((i) => i.value), 1);
  return (
    <Box sx={{ display: "grid", gap: 2 }}>
      {items.map((item, index) => (
        <Box key={item.label} onClick={onItemClick ? () => onItemClick(item) : undefined} sx={onItemClick ? { cursor: "pointer", "&:hover .MuiTypography-root:first-of-type": { color: "primary.main" } } : undefined}>
          <Box sx={{ display: "flex", justifyContent: "space-between", mb: 0.75, gap: 2 }}>
            <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>{item.label}</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ fontVariantNumeric: "tabular-nums", flexShrink: 0 }}>{valueFormat(item.value)}{item.meta ? ` · ${item.meta}` : ""}</Typography>
          </Box>
          <Box sx={{ height: 8, borderRadius: 1, bgcolor: "action.hover", overflow: "hidden" }}>
            <Box
              sx={{
                height: "100%", borderRadius: 1, width: `${(item.value / max) * 100}%`, bgcolor: item.color || chartColors[(index + colorOffset) % chartColors.length],
                transformOrigin: "left", animation: "ff-grow .9s cubic-bezier(.22,1,.36,1) both", animationDelay: `${index * 80}ms`,
                "@keyframes ff-grow": { from: { transform: "scaleX(0)" }, to: { transform: "scaleX(1)" } },
              }}
            />
          </Box>
        </Box>
      ))}
    </Box>
  );
}

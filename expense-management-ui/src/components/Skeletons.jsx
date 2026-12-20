import { Box, Skeleton } from "@mui/material";
import Surface from "./Surface";

export function StatGridSkeleton({ count = 4 }) {
  return (
    <Box sx={{ display: "grid", gap: 2.5, gridTemplateColumns: { xs: "1fr 1fr", lg: `repeat(${count}, 1fr)` } }}>
      {Array.from({ length: count }).map((_, i) => (
        <Surface key={i} sx={{ p: 2.75 }}>
          <Skeleton width="50%" height={16} />
          <Skeleton width="70%" height={42} sx={{ mt: 1 }} />
        </Surface>
      ))}
    </Box>
  );
}

export function CardSkeleton({ height = 320 }) {
  return (
    <Surface sx={{ p: 3 }}>
      <Skeleton width="40%" height={24} />
      <Skeleton variant="rounded" height={height} sx={{ mt: 2, borderRadius: 3 }} />
    </Surface>
  );
}

export function RowsSkeleton({ rows = 6 }) {
  return (
    <Box sx={{ p: 2.5, display: "grid", gap: 1.5 }}>
      {Array.from({ length: rows }).map((_, i) => (
        <Box key={i} sx={{ display: "flex", gap: 2, alignItems: "center" }}>
          <Skeleton variant="circular" width={38} height={38} />
          <Box sx={{ flex: 1 }}><Skeleton width="38%" /><Skeleton width="22%" height={14} /></Box>
          <Skeleton width={90} height={28} sx={{ borderRadius: 2 }} />
        </Box>
      ))}
    </Box>
  );
}

export function PageSkeleton() {
  return (
    <Box sx={{ display: "grid", gap: 3 }}>
      <Box><Skeleton width={260} height={44} /><Skeleton width={360} /></Box>
      <StatGridSkeleton />
      <Box sx={{ display: "grid", gap: 3, gridTemplateColumns: { xs: "1fr", lg: "2fr 1fr" } }}>
        <CardSkeleton /><CardSkeleton />
      </Box>
    </Box>
  );
}

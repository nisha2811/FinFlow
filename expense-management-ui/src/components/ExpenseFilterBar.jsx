import { Box, Button, InputAdornment, MenuItem, TextField } from "@mui/material";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import FilterAltOffRoundedIcon from "@mui/icons-material/FilterAltOffRounded";
import { useSettings } from "../context/SettingsContext";

export default function ExpenseFilterBar({ filters, update, reset, showStatus = true, placeholder = "Search title, category or employee…" }) {
  const { categories } = useSettings();
  const dirty = filters.q || filters.category || filters.date_from || filters.date_to || (showStatus && filters.status);
  return (
    <Box sx={{ display: "grid", gap: 1.5, gridTemplateColumns: { xs: "1fr 1fr", md: showStatus ? "2.2fr 1fr 1fr 1fr 1fr auto" : "2.2fr 1fr 1fr 1fr auto" }, alignItems: "center" }}>
      <TextField
        size="small" placeholder={placeholder} value={filters.q} onChange={(e) => update({ q: e.target.value })} sx={{ gridColumn: { xs: "1 / -1", md: "auto" } }}
        slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchRoundedIcon fontSize="small" /></InputAdornment> }, htmlInput: { "aria-label": "Search expenses" } }}
      />
      {showStatus && (
        <TextField select size="small" label="Status" value={filters.status} onChange={(e) => update({ status: e.target.value })}>
          <MenuItem value="">All statuses</MenuItem>
          <MenuItem value="DRAFT">Draft</MenuItem>
          <MenuItem value="PENDING">Pending</MenuItem>
          <MenuItem value="NEEDS_INFO">Needs info</MenuItem>
          <MenuItem value="APPROVED">Approved</MenuItem>
          <MenuItem value="PAID">Paid</MenuItem>
          <MenuItem value="REJECTED">Rejected</MenuItem>
        </TextField>
      )}
      <TextField select size="small" label="Category" value={filters.category} onChange={(e) => update({ category: e.target.value })}>
        <MenuItem value="">All categories</MenuItem>
        {categories.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}
      </TextField>
      <TextField size="small" type="date" label="From" value={filters.date_from} onChange={(e) => update({ date_from: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
      <TextField size="small" type="date" label="To" value={filters.date_to} onChange={(e) => update({ date_to: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
      <Button onClick={reset} disabled={!dirty} startIcon={<FilterAltOffRoundedIcon />} color="inherit" sx={{ gridColumn: { xs: "1 / -1", md: "auto" } }}>Clear</Button>
    </Box>
  );
}

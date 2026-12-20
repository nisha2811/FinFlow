import { useEffect, useState } from "react";
import { Alert, Box, Chip, InputAdornment, MenuItem, Pagination, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from "@mui/material";
import { alpha } from "@mui/material/styles";
import HistoryEduRoundedIcon from "@mui/icons-material/HistoryEduRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import api from "../api/api";
import EmptyState from "../components/EmptyState";
import PageHeader from "../components/PageHeader";
import { RowsSkeleton } from "../components/Skeletons";
import Surface from "../components/Surface";
import { Item, Stagger } from "../components/motion";
import { useDebounce } from "../hooks/useDebounce";
import { getErrorMessage } from "../utils/errors";
import { formatDateTime } from "../utils/format";

const LIMIT = 20;
const tone = (a) => (/(REJECT|DELETE|DEACTIV|FAILED|LOCKED)/.test(a) ? "#E11D48" : /(APPROV|ACTIVATED|CREATED|REGISTER|ASSIGN)/.test(a) ? "#16A34A" : /(LOGIN|RESET|PROFILE)/.test(a) ? "#6366F1" : "#0EA5E9");

export default function AuditLogs() {
  const [q, setQ] = useState("");
  const [action, setAction] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const dq = useDebounce(q);

  useEffect(() => { setPage(1); }, [dq, action]);
  useEffect(() => {
    let active = true;
    api.get("/audit", { params: { page, limit: LIMIT, q: dq || undefined, action: action || undefined } })
      .then((r) => active && (setData(r.data), setError("")))
      .catch((e) => active && setError(getErrorMessage(e, "Could not load the audit log")));
    return () => { active = false; };
  }, [page, dq, action]);

  const summary = (d) => Object.entries(d || {}).map(([k, v]) => `${k.replace(/_/g, " ")}: ${v}`).join(" · ");

  return (
    <Stagger sx={{ display: "grid", gap: 3 }}>
      <PageHeader icon={HistoryEduRoundedIcon} title="Audit log" subtitle="A tamper-evident record of sign-ins and changes across the platform." />
      {error && <Alert severity="error">{error}</Alert>}
      <Item>
        <Surface>
          <Box sx={{ p: 2, display: "grid", gap: 1.5, gridTemplateColumns: { xs: "1fr", sm: "2fr 1fr" }, borderBottom: 1, borderColor: "divider" }}>
            <TextField size="small" placeholder="Search user, action or IP address…" value={q} onChange={(e) => setQ(e.target.value)} slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchRoundedIcon fontSize="small" /></InputAdornment> } }} />
            <TextField select size="small" label="Action" value={action} onChange={(e) => setAction(e.target.value)}>
              <MenuItem value="">All actions</MenuItem>
              {(data?.actions || []).map((a) => <MenuItem key={a} value={a}>{a.replace(/_/g, " ")}</MenuItem>)}
            </TextField>
          </Box>
          {!data ? <RowsSkeleton rows={8} /> : data.data.length === 0 ? <EmptyState icon={HistoryEduRoundedIcon} title="No log entries" description="Nothing matches these filters." /> : (
            <>
              <TableContainer>
                <Table size="small">
                  <TableHead><TableRow><TableCell>When</TableCell><TableCell>Action</TableCell><TableCell>User</TableCell><TableCell sx={{ display: { xs: "none", md: "table-cell" } }}>Details</TableCell><TableCell sx={{ display: { xs: "none", lg: "table-cell" } }}>IP</TableCell></TableRow></TableHead>
                  <TableBody>
                    {data.data.map((log) => (
                      <TableRow key={log.id} hover>
                        <TableCell sx={{ whiteSpace: "nowrap", color: "text.secondary" }}>{formatDateTime(log.created_at)}</TableCell>
                        <TableCell><Chip size="small" label={log.action.replace(/_/g, " ")} sx={{ color: tone(log.action), bgcolor: alpha(tone(log.action), 0.12), fontSize: 11 }} /></TableCell>
                        <TableCell><Typography variant="body2" sx={{ fontWeight: 600 }}>{log.user_name || "—"}</Typography><Typography variant="caption" color="text.secondary">{log.user_email}</Typography></TableCell>
                        <TableCell sx={{ display: { xs: "none", md: "table-cell" }, color: "text.secondary", maxWidth: 280 }}><Typography variant="body2" noWrap>{summary(log.details) || "—"}</Typography></TableCell>
                        <TableCell sx={{ display: { xs: "none", lg: "table-cell" }, color: "text.secondary", fontFamily: "monospace", fontSize: 12 }}>{log.ip_address || "—"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
              <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", p: 2, borderTop: 1, borderColor: "divider", flexWrap: "wrap", gap: 1 }}>
                <Typography variant="body2" color="text.secondary">{data.total} entries</Typography>
                {data.total > LIMIT && <Pagination count={Math.ceil(data.total / LIMIT)} page={page} onChange={(_, p) => setPage(p)} color="primary" shape="rounded" siblingCount={0} />}
              </Box>
            </>
          )}
        </Surface>
      </Item>
    </Stagger>
  );
}

import { useEffect, useState } from "react";
import { Alert, Box, Button, LinearProgress, Typography } from "@mui/material";
import PeopleAltRoundedIcon from "@mui/icons-material/PeopleAltRounded";
import DownloadRoundedIcon from "@mui/icons-material/DownloadRounded";
import ReceiptLongRoundedIcon from "@mui/icons-material/ReceiptLongRounded";
import Groups2RoundedIcon from "@mui/icons-material/Groups2Rounded";
import { useNavigate } from "react-router-dom";
import api from "../api/api";
import { UserAvatar } from "../components/Chips";
import EmptyState from "../components/EmptyState";
import PageHeader from "../components/PageHeader";
import { CardSkeleton } from "../components/Skeletons";
import Surface from "../components/Surface";
import { Item, Stagger } from "../components/motion";
import { useToast } from "../context/ToastContext";
import { getErrorMessage } from "../utils/errors";
import { saveBlob } from "../utils/download";

export default function MyEmployees() {
  const navigate = useNavigate();
  const toast = useToast();
  const [team, setTeam] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => { api.get("/auth/team").then((r) => setTeam(r.data)).catch((e) => setError(getErrorMessage(e))); }, []);
  const exportXlsx = async () => { try { saveBlob((await api.get("/auth/employees/export", { responseType: "blob" })).data, "my-team.xlsx"); } catch (e) { toast.error(getErrorMessage(e, "Export failed")); } };

  if (error) return <Alert severity="error">{error}</Alert>;
  const members = team?.employees || [];
  const capacity = team?.capacity || 10;

  return (
    <Stagger sx={{ display: "grid", gap: 3 }}>
      <PageHeader icon={PeopleAltRoundedIcon} title="My team" subtitle="The employees who report to you." actions={<Button variant="outlined" startIcon={<DownloadRoundedIcon />} onClick={exportXlsx} disabled={!members.length}>Export</Button>} />
      {!team ? <CardSkeleton height={200} /> : (
        <>
          <Item>
            <Surface sx={{ p: 3, display: "flex", alignItems: "center", gap: 3, flexWrap: "wrap" }}>
              <Box sx={{ flex: 1, minWidth: 220 }}>
                <Typography variant="overline" color="text.secondary">Team capacity</Typography>
                <Typography variant="h4">{members.length} <Typography component="span" color="text.secondary" variant="h6">/ {capacity}</Typography></Typography>
                <LinearProgress variant="determinate" value={(members.length / capacity) * 100} sx={{ mt: 1.5 }} />
              </Box>
              <Groups2RoundedIcon sx={{ fontSize: 56, color: "primary.main", opacity: 0.35 }} />
            </Surface>
          </Item>
          {members.length === 0 ? (
            <Surface><EmptyState icon={PeopleAltRoundedIcon} title="No team members yet" description="Ask an administrator to assign employees to you." /></Surface>
          ) : (
            <Box sx={{ display: "grid", gap: 2.5, gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr", xl: "repeat(3, 1fr)" } }}>
              {members.map((m) => (
                <Item key={m.id}>
                  <Surface interactive onClick={() => navigate(`/approvals?employee_id=${m.id}`)} sx={{ p: 2.5, display: "flex", alignItems: "center", gap: 2 }}>
                    <UserAvatar name={m.name} size={50} />
                    <Box sx={{ minWidth: 0, flex: 1 }}><Typography noWrap sx={{ fontWeight: 700 }}>{m.name}</Typography><Typography variant="body2" color="text.secondary" noWrap>{m.email}</Typography></Box>
                    <ReceiptLongRoundedIcon color="primary" />
                  </Surface>
                </Item>
              ))}
            </Box>
          )}
        </>
      )}
    </Stagger>
  );
}

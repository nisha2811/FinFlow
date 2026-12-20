import { useEffect, useState } from "react";
import { Box, Button, Dialog, DialogActions, DialogContent, TextField, Typography } from "@mui/material";
import { alpha } from "@mui/material/styles";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import HelpOutlineRoundedIcon from "@mui/icons-material/HelpOutlineRounded";

/**
 * Confirmation modal. With `reasonLabel` it also collects a text reason
 * (required when `reasonRequired`) and passes it to `onConfirm`.
 */
export default function ConfirmDialog({
  open, title, message, confirmLabel = "Confirm", cancelLabel = "Cancel", tone = "primary",
  loading = false, onConfirm, onClose, reasonLabel, reasonRequired = false,
}) {
  const [reason, setReason] = useState("");
  useEffect(() => { if (open) setReason(""); }, [open]);

  const danger = tone === "error";
  const blocked = reasonLabel && reasonRequired && reason.trim().length < 3;
  const Icon = danger ? WarningAmberRoundedIcon : HelpOutlineRoundedIcon;

  return (
    <Dialog open={open} onClose={loading ? undefined : onClose} maxWidth="xs" fullWidth>
      <DialogContent sx={{ pt: 4, textAlign: "center" }}>
        <Box sx={{ width: 60, height: 60, mx: "auto", mb: 2, borderRadius: "50%", display: "grid", placeItems: "center", color: danger ? "error.main" : "primary.main", bgcolor: (t) => alpha(danger ? t.palette.error.main : t.palette.primary.main, 0.12) }}>
          <Icon sx={{ fontSize: 30 }} />
        </Box>
        <Typography variant="h6" sx={{ mb: 1 }}>{title}</Typography>
        <Typography color="text.secondary" sx={{ mb: reasonLabel ? 2.5 : 0 }}>{message}</Typography>
        {reasonLabel && (
          <TextField
            autoFocus fullWidth multiline minRows={2} maxRows={5} label={reasonLabel} value={reason}
            onChange={(e) => setReason(e.target.value)} slotProps={{ htmlInput: { maxLength: 500 } }}
            helperText={reasonRequired ? "A short reason is required" : "Optional"}
          />
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 3, gap: 1 }}>
        <Button fullWidth variant="outlined" color="inherit" onClick={onClose} disabled={loading}>{cancelLabel}</Button>
        <Button
          fullWidth variant="contained" color={danger ? "error" : "primary"} disabled={loading || blocked}
          onClick={() => onConfirm(reason.trim())}
        >
          {loading ? "Please wait…" : confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

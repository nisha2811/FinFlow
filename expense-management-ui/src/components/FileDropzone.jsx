import { useEffect, useRef, useState } from "react";
import { Box, IconButton, Typography } from "@mui/material";
import { alpha } from "@mui/material/styles";
import CloudUploadRoundedIcon from "@mui/icons-material/CloudUploadRounded";
import PictureAsPdfRoundedIcon from "@mui/icons-material/PictureAsPdfRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import { AnimatePresence, motion } from "framer-motion";
import { MAX_RECEIPT_MB } from "../utils/constants";

const ALLOWED = ["image/jpeg", "image/png", "application/pdf"];

const prettySize = (bytes) => (bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

export default function FileDropzone({ file, onChange, error, onReject }) {
  const input = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [preview, setPreview] = useState(null);

  useEffect(() => {
    if (file && file.type.startsWith("image/")) {
      const url = URL.createObjectURL(file);
      setPreview(url);
      return () => URL.revokeObjectURL(url);
    }
    setPreview(null);
    return undefined;
  }, [file]);

  const accept = (candidate) => {
    if (!candidate) return;
    if (!ALLOWED.includes(candidate.type)) return onReject?.("Only JPG, PNG or PDF files are allowed");
    if (candidate.size > MAX_RECEIPT_MB * 1024 * 1024) return onReject?.(`File must be smaller than ${MAX_RECEIPT_MB} MB`);
    onChange(candidate);
  };

  return (
    <Box>
      <Box
        role="button"
        tabIndex={0}
        aria-label="Upload receipt"
        onClick={() => input.current?.click()}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && input.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); accept(e.dataTransfer.files?.[0]); }}
        sx={{
          cursor: "pointer", borderRadius: 1, p: file ? 2 : 4, textAlign: "center", transition: "all .2s ease",
          border: "2px dashed", borderColor: error ? "error.main" : dragging ? "primary.main" : "divider",
          bgcolor: (t) => (dragging ? alpha(t.palette.primary.main, 0.08) : t.custom.surfaceAlt),
          "&:hover, &:focus-visible": { borderColor: "primary.main", outline: "none", bgcolor: (t) => alpha(t.palette.primary.main, 0.05) },
        }}
      >
        <input ref={input} type="file" hidden accept=".jpg,.jpeg,.png,.pdf" onChange={(e) => { accept(e.target.files?.[0]); e.target.value = ""; }} />
        <AnimatePresence mode="wait" initial={false}>
          {file ? (
            <motion.div key="file" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>
              <Box sx={{ display: "flex", alignItems: "center", gap: 2, textAlign: "left" }}>
                <Box sx={{ width: 64, height: 64, borderRadius: 1, overflow: "hidden", display: "grid", placeItems: "center", bgcolor: "action.hover", flexShrink: 0 }}>
                  {preview ? <Box component="img" src={preview} alt="Receipt preview" sx={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <PictureAsPdfRoundedIcon color="error" sx={{ fontSize: 32 }} />}
                </Box>
                <Box sx={{ minWidth: 0, flex: 1 }}>
                  <Typography noWrap sx={{ fontWeight: 600 }}>{file.name}</Typography>
                  <Typography variant="caption" color="text.secondary">{prettySize(file.size)} · click to replace</Typography>
                </Box>
                <IconButton aria-label="Remove file" onClick={(e) => { e.stopPropagation(); onChange(null); }}><CloseRoundedIcon /></IconButton>
              </Box>
            </motion.div>
          ) : (
            <motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <motion.div animate={dragging ? { y: -6, scale: 1.1 } : { y: 0, scale: 1 }}>
                <CloudUploadRoundedIcon sx={{ fontSize: 44, color: "primary.main", mb: 1 }} />
              </motion.div>
              <Typography sx={{ fontWeight: 600 }}>Drop your receipt here, or <Box component="span" sx={{ color: "primary.main" }}>browse</Box></Typography>
              <Typography variant="caption" color="text.secondary">JPG, PNG or PDF · up to {MAX_RECEIPT_MB} MB</Typography>
            </motion.div>
          )}
        </AnimatePresence>
      </Box>
      {error && <Typography variant="caption" color="error" sx={{ mt: 0.75, display: "block", fontWeight: 500 }}>{error}</Typography>}
    </Box>
  );
}

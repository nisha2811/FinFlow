import { useMemo, useState } from "react";
import { Box, Button, IconButton, InputAdornment, MenuItem, Popover, Tab, Tabs, TextField, Tooltip, Typography } from "@mui/material";
import CalculateRoundedIcon from "@mui/icons-material/CalculateRounded";
import BackspaceRoundedIcon from "@mui/icons-material/BackspaceRounded";
import SwapVertRoundedIcon from "@mui/icons-material/SwapVertRounded";
import { useSettings } from "../context/SettingsContext";
import { formatCurrency } from "../utils/format";

const KEYS = ["C", "(", ")", "÷", "7", "8", "9", "×", "4", "5", "6", "−", "1", "2", "3", "+", "0", ".", "⌫", "="];

function safeEval(expr) {
  const cleaned = expr.replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-");
  if (!/^[0-9+\-*/().\s%]*$/.test(cleaned) || !cleaned.trim()) return null;
  try {
    const result = Function(`"use strict"; return (${cleaned.replace(/(\d+(?:\.\d+)?)%/g, "($1/100)")})`)();
    return Number.isFinite(result) ? Math.round(result * 1e8) / 1e8 : null;
  } catch { return null; }
}

function Basic() {
  const [expr, setExpr] = useState("");
  const result = useMemo(() => safeEval(expr), [expr]);
  const press = (k) => {
    if (k === "C") return setExpr("");
    if (k === "⌫") return setExpr((e) => e.slice(0, -1));
    if (k === "=") return result != null && setExpr(String(result));
    setExpr((e) => e + k);
  };
  return (
    <Box>
      <Box sx={{ p: 2, mb: 1.5, borderRadius: 2, bgcolor: "action.hover", textAlign: "right", minHeight: 78 }}>
        <Typography variant="body2" color="text.secondary" sx={{ minHeight: 22, wordBreak: "break-all" }}>{expr || "0"}</Typography>
        <Typography variant="h5" sx={{ fontVariantNumeric: "tabular-nums" }}>{result != null ? result.toLocaleString("en-IN") : "—"}</Typography>
      </Box>
      <Box sx={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 1 }}>
        {KEYS.map((k) => (
          <Button key={k} onClick={() => press(k)} variant={k === "=" ? "contained" : "outlined"} color={k === "C" ? "error" : "primary"} sx={{ minWidth: 0, py: 1.2, fontSize: 16, fontWeight: 700 }} aria-label={k === "⌫" ? "Backspace" : k}>
            {k === "⌫" ? <BackspaceRoundedIcon fontSize="small" /> : k}
          </Button>
        ))}
      </Box>
      <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1.5 }}>Tip: use % like 18% of a number — e.g. 2500 × 18%</Typography>
    </Box>
  );
}

function Currency() {
  const { exchange_rates: rates, currencies } = useSettings();
  const [amount, setAmount] = useState("100");
  const [from, setFrom] = useState(currencies.includes("USD") ? "USD" : currencies[0]);
  const [to, setTo] = useState("INR");
  const value = (Number(amount) || 0) * (rates[from] || 0) / (rates[to] || 1);
  return (
    <Box sx={{ display: "grid", gap: 2 }}>
      <TextField label="Amount" type="number" value={amount} onChange={(e) => setAmount(e.target.value)} size="small" />
      <Box sx={{ display: "grid", gridTemplateColumns: "1fr auto 1fr", gap: 1, alignItems: "center" }}>
        <TextField select size="small" label="From" value={from} onChange={(e) => setFrom(e.target.value)}>{currencies.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}</TextField>
        <IconButton onClick={() => { setFrom(to); setTo(from); }} aria-label="Swap currencies"><SwapVertRoundedIcon /></IconButton>
        <TextField select size="small" label="To" value={to} onChange={(e) => setTo(e.target.value)}>{currencies.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}</TextField>
      </Box>
      <Box sx={{ p: 2, borderRadius: 2, bgcolor: "action.hover", textAlign: "center" }}>
        <Typography variant="h5">{to === "INR" ? formatCurrency(value) : `${value.toLocaleString("en-IN", { maximumFractionDigits: 2 })} ${to}`}</Typography>
        <Typography variant="caption" color="text.secondary">1 {from} = {((rates[from] || 0) / (rates[to] || 1)).toLocaleString("en-IN", { maximumFractionDigits: 4 })} {to}</Typography>
      </Box>
    </Box>
  );
}

function TaxSplit() {
  const [amount, setAmount] = useState("1180");
  const [rate, setRate] = useState("18");
  const [people, setPeople] = useState("2");
  const [tip, setTip] = useState("0");
  const a = Number(amount) || 0, r = Number(rate) || 0, n = Math.max(1, Math.floor(Number(people) || 1)), t = Number(tip) || 0;
  const base = a / (1 + r / 100);
  const tax = a - base;
  const total = a + (a * t) / 100;
  return (
    <Box sx={{ display: "grid", gap: 2 }}>
      <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 1.5 }}>
        <TextField label="Bill (incl. tax)" type="number" size="small" value={amount} onChange={(e) => setAmount(e.target.value)} slotProps={{ input: { startAdornment: <InputAdornment position="start">₹</InputAdornment> } }} />
        <TextField label="GST / tax %" type="number" size="small" value={rate} onChange={(e) => setRate(e.target.value)} />
        <TextField label="Split between" type="number" size="small" value={people} onChange={(e) => setPeople(e.target.value)} />
        <TextField label="Tip %" type="number" size="small" value={tip} onChange={(e) => setTip(e.target.value)} />
      </Box>
      <Box sx={{ p: 2, borderRadius: 2, bgcolor: "action.hover", display: "grid", gap: 0.75 }}>
        {[["Amount before tax", formatCurrency(base)], ["Tax included", formatCurrency(tax)], ["Total with tip", formatCurrency(total)]].map(([k, v]) => (
          <Box key={k} sx={{ display: "flex", justifyContent: "space-between" }}><Typography variant="body2" color="text.secondary">{k}</Typography><Typography variant="body2" sx={{ fontWeight: 700 }}>{v}</Typography></Box>
        ))}
        <Box sx={{ display: "flex", justifyContent: "space-between", pt: 0.75, borderTop: 1, borderColor: "divider" }}><Typography sx={{ fontWeight: 700 }}>Each person pays</Typography><Typography sx={{ fontWeight: 800, color: "primary.main" }}>{formatCurrency(total / n)}</Typography></Box>
      </Box>
    </Box>
  );
}

export default function CalculatorMenu() {
  const [anchor, setAnchor] = useState(null);
  const [tab, setTab] = useState(0);
  return (
    <>
      <Tooltip title="Calculator"><IconButton aria-label="Open calculator" onClick={(e) => setAnchor(e.currentTarget)}><CalculateRoundedIcon /></IconButton></Tooltip>
      <Popover open={Boolean(anchor)} anchorEl={anchor} onClose={() => setAnchor(null)} anchorOrigin={{ vertical: "bottom", horizontal: "right" }} transformOrigin={{ vertical: "top", horizontal: "right" }} slotProps={{ paper: { sx: { width: { xs: "calc(100vw - 24px)", sm: 360 }, p: 2, mt: 1 } } }}>
        <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="fullWidth" sx={{ mb: 2 }}>
          <Tab label="Basic" /><Tab label="Currency" /><Tab label="Tax & split" />
        </Tabs>
        {tab === 0 && <Basic />}
        {tab === 1 && <Currency />}
        {tab === 2 && <TaxSplit />}
      </Popover>
    </>
  );
}

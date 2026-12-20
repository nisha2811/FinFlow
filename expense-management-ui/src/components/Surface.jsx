import { Card } from "@mui/material";

/** The standard raised panel. `interactive` adds the hover lift. */
export default function Surface({ children, interactive = false, sx, ...rest }) {
  return (
    <Card
      sx={{
        ...(interactive && {
          cursor: "pointer",
          transition: "transform .25s cubic-bezier(.22,1,.36,1), box-shadow .25s ease, border-color .25s ease",
          "&:hover": { transform: "translateY(-3px)", boxShadow: (t) => t.custom.shadow.md, borderColor: "primary.main" },
        }),
        ...sx,
      }}
      {...rest}
    >
      {children}
    </Card>
  );
}

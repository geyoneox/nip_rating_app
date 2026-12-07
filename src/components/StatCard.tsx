import type { ReactNode } from "react";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Skeleton from "@mui/material/Skeleton";
import Typography from "@mui/material/Typography";
import { alpha } from "@mui/material/styles";
import { taruviTokens } from "../theme/themeOptions";

export type StatTone = "primary" | "success" | "warning" | "error" | "info" | "secondary";

export type StatCardProps = {
  /** A `*Rounded` icon element. */
  icon: ReactNode;
  label: string;
  /** `undefined` shows a skeleton while the number loads. */
  value?: number | string;
  tone?: StatTone;
  /** Small line under the number. */
  hint?: string;
  /** Makes the card a button, for example to apply a filter. */
  onClick?: () => void;
  /** Marks the card as the active filter. Only used with `onClick`. */
  selected?: boolean;
};

/** A plain bordered card: label, number and a small coloured icon. The selected card gets a coloured border. */
export const StatCard = ({ icon, label, value, tone = "primary", hint, onClick, selected }: StatCardProps) => {
  const body = (
    <Box
      sx={(t) => ({
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 2,
        width: "100%",
        textAlign: "left",
        px: 2,
        py: 1.75,
        borderRadius: `${taruviTokens.radius.md}px`,
        border: `1px solid ${selected ? t.palette[tone].main : t.palette.divider}`,
        boxShadow: selected ? `inset 0 -3px 0 ${t.palette[tone].main}` : "none",
        backgroundColor: selected ? alpha(t.palette[tone].main, 0.05) : t.palette.background.paper,
        transition: taruviTokens.transition.base,
      })}
    >
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="body2" component="p" sx={{ color: "text.secondary", fontWeight: 500 }}>
          {label}
        </Typography>
        {value === undefined ? (
          <Skeleton variant="text" width={56} height={36} />
        ) : (
          <Typography component="p" sx={{ fontSize: "1.625rem", fontWeight: 600, lineHeight: 1.25 }}>
            {typeof value === "number" ? value.toLocaleString() : value}
          </Typography>
        )}
        {hint ? (
          <Typography variant="caption" component="p" sx={{ color: "text.secondary" }}>
            {hint}
          </Typography>
        ) : null}
      </Box>
      <Box aria-hidden="true" sx={{ flexShrink: 0, display: "flex", color: `${tone}.main`, "& .MuiSvgIcon-root": { fontSize: 28 } }}>
        {icon}
      </Box>
    </Box>
  );

  if (!onClick) return body;
  return (
    <ButtonBase
      onClick={onClick}
      aria-pressed={Boolean(selected)}
      aria-label={`${label}: ${value ?? "loading"}. Show only these runs.`}
      sx={(t) => ({
        display: "block",
        width: "100%",
        borderRadius: `${taruviTokens.radius.md}px`,
        "&:hover > div": { borderColor: t.palette[tone].main },
        "&.Mui-focusVisible": { outline: `2px solid ${t.palette.primary.main}`, outlineOffset: 2 },
      })}
    >
      {body}
    </ButtonBase>
  );
};

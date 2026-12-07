import type { ReactElement } from "react";
import Chip from "@mui/material/Chip";
import { keyframes } from "@mui/material/styles";
import AutorenewRoundedIcon from "@mui/icons-material/AutorenewRounded";
import BlockRoundedIcon from "@mui/icons-material/BlockRounded";
import ErrorRoundedIcon from "@mui/icons-material/ErrorRounded";
import HourglassTopRoundedIcon from "@mui/icons-material/HourglassTopRounded";
import TaskAltRoundedIcon from "@mui/icons-material/TaskAltRounded";
import VerifiedRoundedIcon from "@mui/icons-material/VerifiedRounded";
import { runStatus, type NipRun, type RunStatusLabel } from "../lib/nip";

const spin = keyframes`from { transform: rotate(0deg); } to { transform: rotate(360deg); }`;

const ICONS: Record<RunStatusLabel, ReactElement> = {
  Validating: <AutorenewRoundedIcon />,
  Cancelled: <BlockRoundedIcon />,
  Failed: <ErrorRoundedIcon />,
  Validated: <VerifiedRoundedIcon />,
  Extracted: <TaskAltRoundedIcon />,
  Processing: <HourglassTopRoundedIcon />,
};

/** The run status as a chip with an icon. The text label always stays, so colour is never the only signal. */
export const StatusChip = ({
  run,
  size = "small",
}: {
  run: Pick<NipRun, "extraction_status" | "validation_status">;
  size?: "small" | "medium";
}) => {
  const s = runStatus(run);
  return (
    <Chip
      size={size}
      icon={ICONS[s.label]}
      label={s.label}
      color={s.color}
      variant={s.color === "default" ? "outlined" : "filled"}
      sx={
        s.label === "Validating"
          ? { "& .MuiChip-icon": { "@media (prefers-reduced-motion: no-preference)": { animation: `${spin} 1.4s linear infinite` } } }
          : undefined
      }
    />
  );
};

/* eslint-disable @typescript-eslint/no-explicit-any */
import { useRef, useState, type DragEvent } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import IconButton from "@mui/material/IconButton";
import LinearProgress from "@mui/material/LinearProgress";
import Stack from "@mui/material/Stack";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { alpha } from "@mui/material/styles";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import PictureAsPdfRoundedIcon from "@mui/icons-material/PictureAsPdfRounded";
import TableChartRoundedIcon from "@mui/icons-material/TableChartRounded";
import UploadFileRoundedIcon from "@mui/icons-material/UploadFileRounded";
import { taruviStorageProvider } from "../../providers/refineProviders";
import { BUCKETS, FN, callFn, errorMessage, newId, safeFileName } from "../../lib/nip";

const MAX_BYTES = 50 * 1024 * 1024; // matches the nip-uploads bucket limit
const EXT_TO_TYPE: Record<string, "pdf" | "xlsx" | "xls"> = { pdf: "pdf", xlsx: "xlsx", xls: "xls" };

const fmtSize = (n: number) => (n >= 1024 * 1024 ? `${(n / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/** Returns a reason the file can't be used, or null when it is fine. */
const checkFile = (f: File): string | null => {
  const ext = f.name.split(".").pop()?.toLowerCase() ?? "";
  if (!EXT_TO_TYPE[ext]) return "Only PDF (.pdf) and Excel (.xlsx, .xls) files are allowed.";
  if (f.size === 0) return "That file is empty.";
  if (f.size > MAX_BYTES) return "That file is larger than 50 MB.";
  return null;
};

type Props = {
  open: boolean;
  ownerId?: string;
  onClose: () => void;
  onCreated: (runId: string) => void;
};

export const NewValidationModal = ({ open, ownerId, onClose, onCreated }: Props) => {
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"idle" | "uploading" | "creating">("idle");
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const idle = busy === "idle";

  const reset = () => {
    setFile(null);
    setError(null);
    setBusy("idle");
    setDragging(false);
  };
  const close = () => {
    if (!idle) return;
    reset();
    onClose();
  };

  /** Takes the picked or dropped files; one application per run, so only one is accepted. */
  const pick = (list: FileList | null | undefined) => {
    if (!list || list.length === 0) return;
    if (list.length > 1) {
      setError("Drop one file at a time. Each file becomes its own run.");
      return;
    }
    const f = list[0];
    const problem = checkFile(f);
    setError(problem);
    setFile(problem ? null : f);
  };

  const onDragOver = (e: DragEvent) => {
    e.preventDefault(); // allows the drop
    if (!idle) return;
    e.dataTransfer.dropEffect = "copy";
    setDragging(true);
  };
  const onDragLeave = (e: DragEvent) => {
    // ignore moves between child elements of the zone
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
  };
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (idle) pick(e.dataTransfer.files);
  };

  const start = async () => {
    setError(null);
    if (!file) return setError("Please choose a file.");
    const problem = checkFile(file);
    if (problem) return setError(problem);
    if (!ownerId) return setError("Your account could not be identified. Please sign in again.");
    const sourceType = EXT_TO_TYPE[file.name.split(".").pop()!.toLowerCase()];

    // The id is created here because the file path needs it before the run row exists.
    const runId = newId();
    const path = `${ownerId}/${runId}/${Date.now()}_${safeFileName(file.name)}`;

    try {
      setBusy("uploading");
      const res: any = await taruviStorageProvider.create({
        resource: BUCKETS.uploads,
        variables: { files: [file], paths: [path] },
        meta: {},
      } as any);
      const failed = res?.data?.failed ?? res?.failed;
      if (Array.isArray(failed) && failed.length > 0) throw new Error("Upload failed. Please try again.");
    } catch (e) {
      setBusy("idle");
      return setError(
        errorMessage(e).startsWith("You do not have")
          ? "Upload failed. You do not have permission to upload files."
          : "Upload failed. Please try again.",
      );
    }

    try {
      setBusy("creating");
      await callFn(FN.createRun, {
        run_id: runId,
        file_name: file.name,
        file_ref: path,
        source_type: sourceType,
      });
    } catch (e) {
      setBusy("idle");
      return setError(`The file was uploaded but the run could not be created. ${errorMessage(e)}`);
    }

    reset();
    onCreated(runId);
  };

  const isPdf = file?.name.toLowerCase().endsWith(".pdf");

  return (
    <Dialog
      open={open}
      onClose={close}
      fullWidth
      maxWidth="sm"
      // a file dropped next to the zone must not make the browser open it and leave the app
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => e.preventDefault()}
    >
      <DialogTitle>New Validation</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <Typography variant="body2" color="text.secondary">
            Upload one tabbed application (PDF or Excel). Extraction starts automatically.
          </Typography>
          {error ? (
            <Alert severity="error" onClose={() => setError(null)}>
              {error}
            </Alert>
          ) : null}

          <Box
            role="button"
            tabIndex={idle ? 0 : -1}
            aria-disabled={!idle}
            aria-label="Upload a file: click to choose, or drag and drop a PDF or Excel file here"
            onClick={() => idle && inputRef.current?.click()}
            onKeyDown={(e) => {
              if (idle && (e.key === "Enter" || e.key === " ")) {
                e.preventDefault();
                inputRef.current?.click();
              }
            }}
            onDragEnter={onDragOver}
            onDragOver={onDragOver}
            onDragLeave={onDragLeave}
            onDrop={onDrop}
            sx={(t) => ({
              px: 3,
              py: 4,
              textAlign: "center",
              borderRadius: 1,
              border: `2px dashed ${dragging ? t.palette.primary.main : t.palette.divider}`,
              bgcolor: dragging ? alpha(t.palette.primary.main, 0.06) : "transparent",
              cursor: idle ? "pointer" : "default",
              opacity: idle ? 1 : 0.6,
              transition: "border-color 120ms, background-color 120ms",
              "&:hover": idle ? { borderColor: "primary.main" } : undefined,
              "&:focus-visible": { outline: `2px solid ${t.palette.primary.main}`, outlineOffset: 2 },
            })}
          >
            <UploadFileRoundedIcon aria-hidden="true" color="primary" sx={{ fontSize: 40, mb: 1 }} />
            <Typography variant="body1">
              {dragging ? "Drop the file to add it" : "Click to upload or drag and drop"}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              One PDF or Excel file (.pdf, .xlsx, .xls), up to 50 MB.
            </Typography>
            <input
              ref={inputRef}
              hidden
              type="file"
              accept=".pdf,.xlsx,.xls"
              onChange={(e) => {
                pick(e.target.files);
                e.target.value = ""; // lets the same file be picked again after removing it
              }}
            />
          </Box>

          {file ? (
            <Stack
              direction="row"
              alignItems="center"
              gap={1.5}
              sx={{ px: 1.5, py: 1, border: 1, borderColor: "divider", borderRadius: 1 }}
            >
              <Box aria-hidden="true" sx={{ display: "flex", color: isPdf ? "error.main" : "success.main" }}>
                {isPdf ? <PictureAsPdfRoundedIcon /> : <TableChartRoundedIcon />}
              </Box>
              <Box sx={{ minWidth: 0, flexGrow: 1 }}>
                <Typography variant="body2" sx={{ fontWeight: 600, overflowWrap: "anywhere" }}>
                  {file.name}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {fmtSize(file.size)}
                </Typography>
              </Box>
              <Tooltip title="Remove file">
                <span>
                  <IconButton size="small" aria-label={`Remove ${file.name}`} disabled={!idle} onClick={() => setFile(null)}>
                    <CloseRoundedIcon fontSize="small" />
                  </IconButton>
                </span>
              </Tooltip>
            </Stack>
          ) : null}

          {!idle ? (
            <Stack spacing={0.5}>
              <LinearProgress />
              <Typography variant="caption" color="text.secondary">
                {busy === "uploading" ? "Uploading file…" : "Creating run…"}
              </Typography>
            </Stack>
          ) : null}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" onClick={close} disabled={!idle}>
          Cancel
        </Button>
        <Button variant="contained" onClick={start} disabled={!idle || !file}>
          Start Extraction
        </Button>
      </DialogActions>
    </Dialog>
  );
};

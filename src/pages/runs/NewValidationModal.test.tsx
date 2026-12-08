import { describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithTheme } from "../../test/render";
import { taruviStorageProvider } from "../../providers/refineProviders";
import { callFn } from "../../lib/nip";
import { NewValidationModal } from "./NewValidationModal";

vi.mock("../../lib/nip", async (orig) => ({ ...(await orig<typeof import("../../lib/nip")>()), callFn: vi.fn() }));

const pdf = (name = "Sample Fleet Application.pdf", size = 2048) => new File([new Uint8Array(size)], name, { type: "application/pdf" });

const setup = (owner: { id?: string } = { id: "user-1" }) => {
  const ownerId = owner.id;
  const onCreated = vi.fn();
  const onClose = vi.fn();
  renderWithTheme(<NewValidationModal open ownerId={ownerId} onClose={onClose} onCreated={onCreated} />);
  const zone = screen.getByRole("button", { name: /Upload a file/ });
  const input = document.querySelector('input[type="file"]') as HTMLInputElement;
  return { onCreated, onClose, zone, input };
};

const drop = (el: HTMLElement, files: File[]) =>
  fireEvent.drop(el, { dataTransfer: { files, types: ["Files"], dropEffect: "copy" } });

describe("NewValidationModal: drag and drop upload", () => {
  it("shows the drop zone and keeps Start disabled until a file is chosen", () => {
    setup();
    expect(screen.getByText("Click to upload or drag and drop")).toBeInTheDocument();
    expect(screen.getByText(/One PDF or Excel file/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Start Extraction" })).toBeDisabled();
  });

  it("highlights while a file is dragged over it", () => {
    const { zone } = setup();
    fireEvent.dragOver(zone, { dataTransfer: { files: [], types: ["Files"], dropEffect: "none" } });
    expect(screen.getByText("Drop the file to add it")).toBeInTheDocument();
    fireEvent.dragLeave(zone, { relatedTarget: document.body });
    expect(screen.getByText("Click to upload or drag and drop")).toBeInTheDocument();
  });

  it("accepts a dropped PDF and shows its name and size", () => {
    const { zone } = setup();
    drop(zone, [pdf()]);
    expect(screen.getByText("Sample Fleet Application.pdf")).toBeInTheDocument();
    expect(screen.getByText("2 KB")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Start Extraction" })).toBeEnabled();
  });

  it("accepts Excel files picked with the file chooser", async () => {
    const { input } = setup();
    await userEvent.upload(input, new File(["x"], "Sample Schedule.xlsx"));
    expect(screen.getByText("Sample Schedule.xlsx")).toBeInTheDocument();
  });

  it.each([
    ["a Word file", () => new File(["x"], "notes.docx"), "Only PDF (.pdf) and Excel (.xlsx, .xls) files are allowed."],
    ["an empty file", () => new File([], "empty.pdf"), "That file is empty."],
    ["a file over 50 MB", () => pdf("big.pdf", 50 * 1024 * 1024 + 1), "That file is larger than 50 MB."],
  ])("refuses %s", (_name, make, message) => {
    const { zone } = setup();
    drop(zone, [make()]);
    expect(screen.getByText(message)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Start Extraction" })).toBeDisabled();
  });

  it("refuses several files at once", () => {
    const { zone } = setup();
    drop(zone, [pdf("a.pdf"), pdf("b.pdf")]);
    expect(screen.getByText("Drop one file at a time. Each file becomes its own run.")).toBeInTheDocument();
  });

  it("removes the chosen file", async () => {
    const { zone } = setup();
    drop(zone, [pdf()]);
    await userEvent.click(screen.getByRole("button", { name: "Remove Sample Fleet Application.pdf" }));
    expect(screen.queryByText("Sample Fleet Application.pdf")).toBeNull();
    expect(screen.getByRole("button", { name: "Start Extraction" })).toBeDisabled();
  });

  it("opens the file chooser from the keyboard", async () => {
    const { zone, input } = setup();
    const click = vi.spyOn(input, "click");
    zone.focus();
    await userEvent.keyboard("{Enter}");
    expect(click).toHaveBeenCalled();
  });

  it("uploads to the owner's folder, creates the run and reports its id", async () => {
    vi.mocked(taruviStorageProvider.create).mockResolvedValue({ data: { failed: [] } } as any);
    vi.mocked(callFn).mockResolvedValue({ success: true });
    const { zone, onCreated } = setup({ id: "user-1" });
    drop(zone, [pdf("Sample Fleet (v2).pdf")]);
    await userEvent.click(screen.getByRole("button", { name: "Start Extraction" }));

    await waitFor(() => expect(onCreated).toHaveBeenCalledTimes(1));
    const upload = vi.mocked(taruviStorageProvider.create).mock.calls[0][0] as any;
    expect(upload.resource).toBe("nip-uploads");
    const path: string = upload.variables.paths[0];
    const runId = onCreated.mock.calls[0][0];
    expect(path.startsWith(`user-1/${runId}/`)).toBe(true);
    expect(path.endsWith("_Sample_Fleet__v2_.pdf")).toBe(true); // safe file name in storage
    expect(callFn).toHaveBeenCalledWith("nip_create_run", {
      run_id: runId,
      file_name: "Sample Fleet (v2).pdf",
      file_ref: path,
      source_type: "pdf",
    });
  });

  it("explains an upload failure and creates no run", async () => {
    vi.mocked(taruviStorageProvider.create).mockRejectedValue(new Error("network"));
    const { zone, onCreated } = setup();
    drop(zone, [pdf()]);
    await userEvent.click(screen.getByRole("button", { name: "Start Extraction" }));
    expect(await screen.findByText("Upload failed. Please try again.")).toBeInTheDocument();
    expect(callFn).not.toHaveBeenCalled();
    expect(onCreated).not.toHaveBeenCalled();
  });

  it("explains when the file uploaded but the run could not be created", async () => {
    vi.mocked(taruviStorageProvider.create).mockResolvedValue({ data: {} } as any);
    vi.mocked(callFn).mockRejectedValue(new Error("Program not found."));
    const { zone } = setup();
    drop(zone, [pdf()]);
    await userEvent.click(screen.getByRole("button", { name: "Start Extraction" }));
    expect(await screen.findByText(/The file was uploaded but the run could not be created. Program not found./)).toBeInTheDocument();
  });

  it("asks the user to sign in again when the account is unknown", async () => {
    const { zone } = setup({});
    drop(zone, [pdf()]);
    await userEvent.click(screen.getByRole("button", { name: "Start Extraction" }));
    expect(screen.getByText("Your account could not be identified. Please sign in again.")).toBeInTheDocument();
    expect(taruviStorageProvider.create).not.toHaveBeenCalled();
  });

  it("Cancel closes the window", async () => {
    const { onClose } = setup();
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalled();
  });
});

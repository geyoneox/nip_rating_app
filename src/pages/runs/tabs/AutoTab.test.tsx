import { describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithTheme } from "../../../test/render";
import { callFn, type NipRun, type NipValidationResult, type NipVehicle } from "../../../lib/nip";
import { taruviAppProvider } from "../../../providers/refineProviders";
import { AutoTab } from "./AutoTab";

vi.mock("../../../lib/nip", async (orig) => ({ ...(await orig<typeof import("../../../lib/nip")>()), callFn: vi.fn() }));

// Sample data only (no real insured or vehicles).
const GOOD = ["1HGCM82633A004352", "1M8GDM9AXKP042788", "11111111111111111", "2HGFG12878H500017"];
const run = {
  id: "run-1",
  validation_status: "complete",
  extraction_status: "complete",
  queue_diagnostics: { uniqueVinCount: 4, duplicateVinCount: 1, invalidVinCount: 1, blankVinCount: 1, placeholderVinCount: 1 },
} as unknown as NipRun;

let n = 0;
const veh = (over: Partial<NipVehicle>): NipVehicle =>
  ({ id: `v${++n}`, run_id: "run-1", owner_id: "u", row_number: n, is_trailer: false, is_duplicate: false, make: "FORD", ...over }) as NipVehicle;
const res = (vin: string, over: Partial<NipValidationResult>): NipValidationResult =>
  ({ id: `res-${vin}`, run_id: "run-1", vin, success: true, skipped: false, ...over }) as NipValidationResult;

const vehicles = [
  veh({ vin: GOOD[0] }), // passed
  veh({ vin: GOOD[1] }), // failed: PriceDigest
  veh({ vin: GOOD[2] }), // failed: timeout
  veh({ vin: GOOD[3] }), // pending (no result yet)
  veh({ vin: GOOD[0], is_duplicate: true }), // duplicate
  veh({ vin: "1HGCM82623A004352" }), // check digit wrong, pending
  veh({ vin: "NEED" }), // placeholder: skipped
  veh({ vin: "SHORT123" }), // invalid: skipped
  veh({ vin: "", make: "BIG TEX", body_type: "Trailer", is_trailer: true }), // trailer
];
const results = [
  res(GOOD[0], { success: true }),
  res(GOOD[1], { success: false, error: "No vehicle found" }),
  res(GOOD[2], { success: false, error: "Connection timed out" }),
];

const setup = (over: Partial<Parameters<typeof AutoTab>[0]> = {}) => {
  const props = { run, vehicles, results, canEdit: true, onChanged: vi.fn(), onError: vi.fn(), onRefresh: vi.fn(), ...over };
  renderWithTheme(<AutoTab {...props} />);
  return props;
};

/** The number shown on a dashboard card, found by its label. */
const card = (label: string) => {
  const el = screen.getByText(label).closest(".MuiCard-root") as HTMLElement;
  return within(el).getAllByText(/^\d+$/)[0].textContent;
};

describe("AutoTab dashboard", () => {
  it("counts passed, failed and pending, leaving out trailers and duplicates", () => {
    setup();
    expect(card("Total Vehicles")).toBe("7");
    expect(card("Passed")).toBe("1");
    expect(card("Failed")).toBe("2");
    expect(card("Pending")).toBe("2");
  });

  it("shows the queue numbers from extraction", () => {
    setup();
    expect(card("Unique VINs Queued")).toBe("4");
    expect(card("Duplicate Rows Skipped")).toBe("1");
    expect(card("Invalid VINs Skipped")).toBe("1");
    expect(card("Blank / Placeholder Skipped")).toBe("2");
    expect(card("Trailers (Tabbed App Only)")).toBe("1");
  });

  it("warns about VINs that fail the check digit", () => {
    setup();
    expect(screen.getByText(/1 VIN fail the VIN check digit/)).toBeInTheDocument();
    expect(screen.getByText("CHECK DIGIT")).toBeInTheDocument();
  });

  it("flags invalid VINs, trailers and duplicates in the table", async () => {
    setup();
    expect(screen.getByText("INVALID VIN")).toBeInTheDocument();
    expect(screen.getByText("TRAILER")).toBeInTheDocument();
    expect(screen.getByText("Tabbed app only")).toBeInTheDocument();
    expect(screen.queryByText("DUPLICATE")).toBeNull(); // duplicates hidden by default
    await userEvent.click(screen.getByRole("checkbox", { name: /Hide duplicate VINs \(1\)/ }));
    expect(screen.getByText("DUPLICATE")).toBeInTheDocument();
  });

  it("filters the table by failure reason and clears the filter", async () => {
    setup();
    await userEvent.click(screen.getByRole("button", { name: /Scraper service connection timeout/ }));
    expect(screen.getByText("Showing 1-1 of 1 vehicle rows")).toBeInTheDocument();
    expect(screen.getByText(GOOD[2])).toBeInTheDocument();
    expect(screen.queryByText(GOOD[0])).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: /Clear Filter/ }));
    expect(screen.getByText(GOOD[0])).toBeInTheDocument();
  });
});

describe("AutoTab validation actions", () => {
  it("validates all VINs", async () => {
    vi.mocked(callFn).mockResolvedValue({ success: true });
    const p = setup();
    await userEvent.click(screen.getByRole("button", { name: "Validate VINs (PriceDigest)" }));
    expect(callFn).toHaveBeenCalledWith("nip_validate_start", { run_id: "run-1", mode: "all", selected_vins: undefined });
    await waitFor(() => expect(p.onChanged).toHaveBeenCalled());
  });

  it("retries only the failed VINs", async () => {
    vi.mocked(callFn).mockResolvedValue({ success: true });
    setup();
    await userEvent.click(screen.getByRole("button", { name: "Retry Failed (2)" }));
    expect(callFn).toHaveBeenCalledWith("nip_validate_start", { run_id: "run-1", mode: "retry_failed", selected_vins: undefined });
  });

  it("validates only the ticked rows, and only eligible rows can be ticked", async () => {
    vi.mocked(callFn).mockResolvedValue({ success: true });
    setup();
    const selectedBtn = screen.getByRole("button", { name: "Validate Selected VINs (0)" });
    expect(selectedBtn).toBeDisabled();
    expect(screen.getByRole("checkbox", { name: "Select row 6" })).toBeDisabled(); // the NEED placeholder row
    await userEvent.click(screen.getByRole("checkbox", { name: "Select row 1" }));
    await userEvent.click(screen.getByRole("button", { name: "Validate Selected VINs (1)" }));
    expect(callFn).toHaveBeenCalledWith("nip_validate_start", { run_id: "run-1", mode: "selected", selected_vins: [GOOD[0]] });
  });

  it("shows the function's refusal", async () => {
    vi.mocked(callFn).mockRejectedValue(new Error("VIN validation is already running"));
    const p = setup();
    await userEvent.click(screen.getByRole("button", { name: "Validate VINs (PriceDigest)" }));
    await waitFor(() => expect(p.onError).toHaveBeenCalledWith("VIN validation is already running"));
  });

  it("hides the actions from reviewers and says why", () => {
    setup({ canEdit: false });
    expect(screen.queryByRole("button", { name: /Validate/ })).toBeNull();
    expect(screen.getByText("You can view and export this run but not change it.")).toBeInTheDocument();
  });

  it("disables the buttons while validation runs and offers Refresh", async () => {
    const p = setup({ run: { ...run, validation_status: "processing" } as NipRun });
    expect(screen.getByRole("button", { name: "Validate VINs (PriceDigest)" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: /Retry Failed/ })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Refresh" }));
    expect(p.onRefresh).toHaveBeenCalled();
  });

  it("saves a cell edit through nip_save_edits", async () => {
    // saveEdit calls the real callFn, which goes through the (mocked) app provider
    vi.mocked(taruviAppProvider.custom!).mockResolvedValue({ data: { success: true } } as any);
    const p = setup();
    await userEvent.click(screen.getAllByText("FORD")[0]);
    const input = screen.getByRole("textbox", { name: "Make" });
    await userEvent.clear(input);
    await userEvent.type(input, "GMC{Enter}");
    await waitFor(() =>
      expect(taruviAppProvider.custom).toHaveBeenCalledWith(
        expect.objectContaining({
          url: "nip_save_edits",
          payload: { run_id: "run-1", target: "vehicle", record_id: vehicles[0].id, changes: { make: "GMC" } },
        }),
      ),
    );
    await waitFor(() => expect(p.onChanged).toHaveBeenCalled());
  });

  it("saves an emptied cell as no value", async () => {
    vi.mocked(taruviAppProvider.custom!).mockResolvedValue({ data: { success: true } } as any);
    setup();
    await userEvent.click(screen.getAllByText("FORD")[0]);
    await userEvent.clear(screen.getByRole("textbox", { name: "Make" }));
    await userEvent.keyboard("{Enter}");
    await waitFor(() =>
      expect(taruviAppProvider.custom).toHaveBeenCalledWith(expect.objectContaining({ payload: expect.objectContaining({ changes: { make: null } }) })),
    );
  });
});

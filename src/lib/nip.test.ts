import { describe, expect, it, vi } from "vitest";
import { executeFunction } from "../utils/functionHelpers";
import {
  FAILED_EXTRACTION_FILTERS,
  FAILED_VALIDATION_FILTERS,
  callFn,
  errorMessage,
  failureReason,
  hasLogicalFilter,
  isPlaceholderVin,
  isValidVin,
  normalizeVin,
  openExport,
  parseNumber,
  pickList,
  pickOne,
  pickTotal,
  runStatus,
  safeFileName,
  statusToFilters,
  sumCounts,
  vinCheckDigitOk,
  type NipRun,
} from "./nip";

vi.mock("../utils/functionHelpers", () => ({ executeFunction: vi.fn() }));

const GOOD_VIN = "1HGCM82633A004352"; // check digit 3 is correct
const BAD_CHECK_VIN = "1HGCM82623A004352"; // same VIN, check digit changed to 2

type Status = Pick<NipRun, "extraction_status" | "validation_status">;
const st = (extraction_status: Status["extraction_status"], validation_status: Status["validation_status"]): Status => ({
  extraction_status,
  validation_status,
});

describe("runStatus", () => {
  it.each([
    [st("processing", "not_started"), "Processing", "default"],
    [st("complete", "not_started"), "Extracted", "primary"],
    [st("complete", "processing"), "Validating", "info"],
    [st("complete", "complete"), "Validated", "success"],
    [st("complete", "cancelled"), "Cancelled", "warning"],
    [st("failed", "not_started"), "Failed", "error"],
    [st("complete", "failed"), "Failed", "error"],
  ] as const)("%o is %s", (run, label, color) => {
    expect(runStatus(run)).toEqual({ label, color });
  });

  it("shows Validating before Failed while a new validation runs", () => {
    expect(runStatus(st("failed", "processing")).label).toBe("Validating");
  });
});

describe("statusToFilters", () => {
  it("maps each badge to the same server filters", () => {
    expect(statusToFilters("Validated")).toEqual([{ field: "validation_status", operator: "eq", value: "complete" }]);
    expect(statusToFilters("Extracted")).toEqual([
      { field: "extraction_status", operator: "eq", value: "complete" },
      { field: "validation_status", operator: "eq", value: "not_started" },
    ]);
    expect(statusToFilters("All Status")).toEqual([]);
  });

  it("only Failed needs an OR group", () => {
    for (const label of ["Processing", "Extracted", "Validating", "Validated", "Cancelled"]) {
      expect(hasLogicalFilter(statusToFilters(label))).toBe(false);
    }
    expect(hasLogicalFilter(statusToFilters("Failed"))).toBe(true);
  });
});

describe("Failed as two plain queries (the data API rejects OR filters)", () => {
  it("uses no OR or AND groups", () => {
    expect(hasLogicalFilter(FAILED_EXTRACTION_FILTERS)).toBe(false);
    expect(hasLogicalFilter(FAILED_VALIDATION_FILTERS)).toBe(false);
  });

  // Every combination of statuses: the two queries together must select exactly the runs the badge calls Failed,
  // and never the same run twice (otherwise the Failed count would be too high).
  const matches = (filters: any[], run: Record<string, string>) =>
    filters.every((f) => (f.operator === "eq" ? run[f.field] === f.value : run[f.field] !== f.value));
  const extraction = ["processing", "complete", "failed"] as const;
  const validation = ["not_started", "processing", "complete", "cancelled", "failed"] as const;

  for (const e of extraction) {
    for (const v of validation) {
      it(`extraction ${e}, validation ${v}`, () => {
        const run = { lifecycle_status: "active", extraction_status: e, validation_status: v };
        const a = matches(FAILED_EXTRACTION_FILTERS, run);
        const b = matches(FAILED_VALIDATION_FILTERS, run);
        expect(a && b).toBe(false);
        expect(a || b).toBe(e === "failed" || v === "failed");
      });
    }
  }

  it("leaves out runs being deleted", () => {
    const run = { lifecycle_status: "deleting", extraction_status: "failed", validation_status: "not_started" };
    expect(matches(FAILED_EXTRACTION_FILTERS, run)).toBe(false);
  });

  it("sumCounts adds, waits for both, and shows a dash on error", () => {
    expect(sumCounts(2, 3)).toBe(5);
    expect(sumCounts(undefined, 3)).toBeUndefined();
    expect(sumCounts(2, undefined)).toBeUndefined();
    expect(sumCounts("—", 3)).toBe("—");
  });
});

describe("VIN rules", () => {
  it("normalizes case and spaces", () => {
    expect(normalizeVin(" 1hg cm8 2633a004352 ")).toBe(GOOD_VIN);
    expect(normalizeVin(null)).toBe("");
  });

  it("accepts 17 VIN characters and rejects I, O, Q and wrong lengths", () => {
    expect(isValidVin(GOOD_VIN)).toBe(true);
    expect(isValidVin(GOOD_VIN.slice(0, 16))).toBe(false);
    expect(isValidVin(GOOD_VIN + "1")).toBe(false);
    expect(isValidVin("1HGCM82633A00435O")).toBe(false);
    expect(isValidVin("1HGCM82633A00435I")).toBe(false);
    expect(isValidVin("1HGCM82633A00435Q")).toBe(false);
    expect(isValidVin("")).toBe(false);
  });

  it("finds placeholders, ignoring punctuation", () => {
    for (const v of ["NEED", "need", "N/A", "TBD", "Not Available", "unknown"]) expect(isPlaceholderVin(v)).toBe(true);
    expect(isPlaceholderVin(GOOD_VIN)).toBe(false);
    expect(isPlaceholderVin("")).toBe(false);
  });

  it("checks the 9th character on North American VINs", () => {
    expect(vinCheckDigitOk(GOOD_VIN)).toBe(true);
    expect(vinCheckDigitOk(BAD_CHECK_VIN)).toBe(false);
    expect(vinCheckDigitOk("11111111111111111")).toBe(true); // check digit 1 is correct here
  });

  it("does not flag VINs it cannot check", () => {
    expect(vinCheckDigitOk("WVWZZZ1JZXW000001")).toBe(true); // European VIN: no check digit rule
    expect(vinCheckDigitOk("SHORTVIN")).toBe(true);
    expect(vinCheckDigitOk(null)).toBe(true);
  });

  it("accepts X as a check digit of 10", () => {
    expect(vinCheckDigitOk("1M8GDM9AXKP042788")).toBe(true); // weighted sum is 10 mod 11
    expect(vinCheckDigitOk("1M8GDM9A0KP042788")).toBe(false);
  });
});

describe("failureReason", () => {
  it.each([
    [null, "Failed"],
    ["Invalid VIN length", "Invalid VIN length or format"],
    ["bad format", "Invalid VIN length or format"],
    ["Connection timed out", "Scraper service connection timeout"],
    ["Read timeout", "Scraper service connection timeout"],
    ["No vehicle found for VIN", "PriceDigest lookup failed"],
  ])("%s -> %s", (error, reason) => {
    expect(failureReason({ error })).toBe(reason);
  });
});

describe("parsing and file names", () => {
  it("parseNumber reads money text", () => {
    expect(parseNumber("$1,250.50")).toBe(1250.5);
    expect(parseNumber(" 40 000 ")).toBe(40000);
    expect(parseNumber("")).toBeNull();
    expect(parseNumber("abc")).toBeNull();
  });

  it("safeFileName keeps letters, digits, dot, dash and underscore", () => {
    expect(safeFileName("Sample Fleet (v2).pdf")).toBe("Sample_Fleet__v2_.pdf");
    expect(safeFileName("../../etc/passwd")).toBe("._._etc_passwd");
    expect(safeFileName("a..b.xlsx")).toBe("a.b.xlsx");
  });
});

describe("errorMessage", () => {
  it("turns status codes into plain words", () => {
    expect(errorMessage({ statusCode: 403 })).toBe("You do not have permission to do that.");
    expect(errorMessage({ response: { status: 401 } })).toBe("Your session has expired. Please sign in again.");
    expect(errorMessage({ status: 404 })).toBe("This action is not available yet.");
  });

  it("shows only the first line, at most 240 characters", () => {
    expect(errorMessage(new Error("Bad input\n  at stack line"))).toBe("Bad input");
    expect(errorMessage(new Error("x".repeat(300)))).toBe("x".repeat(240) + "…");
    expect(errorMessage({})).toBe("Something went wrong. Please try again.");
  });
});

describe("callFn", () => {
  const exec = vi.mocked(executeFunction);

  it("unwraps the function result envelope", async () => {
    exec.mockResolvedValue({ result: { success: true, run_id: "r1" } });
    await expect(callFn("nip_create_run", { a: 1 })).resolves.toEqual({ success: true, run_id: "r1" });
    expect(exec).toHaveBeenCalledWith("nip_create_run", { a: 1 });
  });

  it("throws the function's own error text when success is false", async () => {
    exec.mockResolvedValue({ data: { success: false, error: "VIN validation is already running" } });
    await expect(callFn("nip_validate_start", {})).rejects.toThrow("VIN validation is already running");
  });

  it("turns transport errors into plain messages", async () => {
    exec.mockRejectedValue({ statusCode: 403 });
    await expect(callFn("nip_delete_run", {})).rejects.toThrow("You do not have permission to do that.");
  });
});

describe("Refine result shapes", () => {
  it("pickList, pickTotal and pickOne read both hook shapes", () => {
    expect(pickList({ result: { data: [1, 2] } })).toEqual([1, 2]);
    expect(pickList({ query: { data: { data: [3] } } })).toEqual([3]);
    expect(pickList(undefined)).toEqual([]);
    expect(pickTotal({ result: { total: 9, data: [] } })).toBe(9);
    expect(pickTotal({ result: { data: [1, 2, 3] } })).toBe(3);
    expect(pickOne({ result: { id: "a" } })).toEqual({ id: "a" });
    expect(pickOne({ query: { data: { data: { id: "b" } } } })).toEqual({ id: "b" });
    expect(pickOne({ result: { data: [] } })).toBeUndefined();
  });
});

describe("openExport", () => {
  it("opens a returned link in a new tab", async () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    await openExport({ url: "https://example.test/file.xlsx" });
    expect(open).toHaveBeenCalledWith("https://example.test/file.xlsx", "_blank", "noopener");
  });

  it("fails clearly when nothing can be downloaded", async () => {
    await expect(openExport({})).rejects.toThrow("no download link");
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";
import { clarify } from "./useClearNotificationProvider";

describe("clarify (error popups)", () => {
  // clarify logs each failure for debugging; keep the test output quiet
  beforeEach(() => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
  });

  it("names the data and explains a 400", () => {
    const out = clarify({
      type: "error",
      key: "nip_runs-useList-notification",
      message: "Error (status code: 400)",
      description: "Query error",
    });
    expect(out.description).toBe("Couldn't load runs");
    expect(out.message).toContain("The server could not run this request");
    expect(out.message).toContain("(code 400, nip_runs)");
    // the vague server text adds nothing, so it is not repeated
    expect(out.message).not.toContain("Query error");
  });

  it("says save for writes and keeps a useful server message", () => {
    const out = clarify({
      type: "error",
      key: "nip_vehicles-useUpdate-notification",
      message: "Error (status code: 409)",
      description: "Row was changed by another user",
    });
    expect(out.description).toBe("Couldn't save vehicles");
    expect(out.message).toContain("Someone else changed it");
    expect(out.message).toContain("Server said: Row was changed by another user.");
  });

  it.each([
    [401, "Your session has ended"],
    [403, "You do not have permission"],
    [404, "It was not found"],
    [429, "Too many requests"],
    [500, "The server had a problem"],
    [503, "The server had a problem"],
  ])("explains status %i", (code, text) => {
    const out = clarify({ type: "error", key: "ref_programs-useList-notification", message: `Error (status code: ${code})` });
    expect(out.description).toBe("Couldn't load programs");
    expect(out.message).toContain(text);
  });

  it("names unknown reference tables and other resources plainly", () => {
    expect(clarify({ type: "error", key: "ref_rules-useList-notification", message: "Error (status code: 400)" }).description).toBe(
      "Couldn't load reference data",
    );
    expect(clarify({ type: "error", key: "some_table-useOne-notification", message: "Error (status code: 400)" }).description).toBe(
      "Couldn't load some table",
    );
  });

  it("handles a missing status code", () => {
    const out = clarify({ type: "error", key: "users-useList-notification", message: "Error (status code: undefined)" });
    expect(out.description).toBe("Couldn't load people");
    expect(out.message).toContain("did not reach the server");
  });

  it("leaves the app's own messages alone", () => {
    const own = { type: "error" as const, message: "Run deleted.", description: "Done" };
    expect(clarify(own)).toEqual(own);
  });
});

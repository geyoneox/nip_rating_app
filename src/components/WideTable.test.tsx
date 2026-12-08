import { describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithTheme } from "../test/render";
import { WideTable, type WideCol } from "./WideTable";

type Row = { id: string; vin: string; make: string; dup?: boolean };
const rows: Row[] = Array.from({ length: 45 }, (_, i) => ({ id: `r${i + 1}`, vin: `VIN${i + 1}`, make: i % 2 ? "FORD" : "CHEVY" }));
const cols: WideCol<Row>[] = [
  { key: "vin", label: "VIN", value: (r) => r.vin },
  { key: "make", label: "Make", editable: true, value: (r) => r.make },
];

describe("WideTable", () => {
  it("shows the first page and numbers the rows", () => {
    renderWithTheme(<WideTable columns={cols} rows={rows} rowId={(r) => r.id} noun="vehicle rows" />);
    expect(screen.getByText("Showing 1-40 of 45 vehicle rows")).toBeInTheDocument();
    expect(screen.getByText("VIN1")).toBeInTheDocument();
    expect(screen.queryByText("VIN41")).toBeNull();
  });

  it("goes to the next page", async () => {
    renderWithTheme(<WideTable columns={cols} rows={rows} rowId={(r) => r.id} />);
    await userEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("VIN41")).toBeInTheDocument();
    expect(screen.getByText("41")).toBeInTheDocument(); // row number continues across pages
  });

  it("shows the empty message, or Loading while loading", () => {
    const { rerender } = renderWithTheme(<WideTable columns={cols} rows={[]} rowId={(r: Row) => r.id} emptyMessage="No vehicles to show." />);
    expect(screen.getByText("No vehicles to show.")).toBeInTheDocument();
    rerender(<WideTable columns={cols} rows={[]} rowId={(r: Row) => r.id} loading emptyMessage="No vehicles to show." />);
    expect(screen.getByText("Loading…")).toBeInTheDocument();
  });

  it("edits a cell and saves on Enter", async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    renderWithTheme(<WideTable columns={cols} rows={rows.slice(0, 2)} rowId={(r) => r.id} onSave={onSave} />);
    await userEvent.click(screen.getByText("CHEVY"));
    const input = screen.getByRole("textbox", { name: "Make" });
    await userEvent.clear(input);
    await userEvent.type(input, "GMC{Enter}");
    expect(onSave).toHaveBeenCalledWith(rows[0], cols[1], "GMC");
    await waitFor(() => expect(screen.queryByRole("textbox", { name: "Make" })).toBeNull());
  });

  it("cancels on Escape without saving", async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    renderWithTheme(<WideTable columns={cols} rows={rows.slice(0, 1)} rowId={(r) => r.id} onSave={onSave} />);
    await userEvent.click(screen.getByText("CHEVY"));
    await userEvent.type(screen.getByRole("textbox", { name: "Make" }), "X{Escape}");
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText("CHEVY")).toBeInTheDocument();
  });

  it("does not save when nothing changed", async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    renderWithTheme(<WideTable columns={cols} rows={rows.slice(0, 1)} rowId={(r) => r.id} onSave={onSave} />);
    await userEvent.click(screen.getByText("CHEVY"));
    await userEvent.keyboard("{Enter}");
    expect(onSave).not.toHaveBeenCalled();
  });

  it("shows the save error under the cell and keeps the editor open", async () => {
    const onSave = vi.fn().mockRejectedValue(new Error("Make is too long."));
    renderWithTheme(<WideTable columns={cols} rows={rows.slice(0, 1)} rowId={(r) => r.id} onSave={onSave} />);
    await userEvent.click(screen.getByText("CHEVY"));
    await userEvent.type(screen.getByRole("textbox", { name: "Make" }), "Y{Enter}");
    expect(await screen.findByText("Make is too long.")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Make" })).toBeInTheDocument();
  });

  it("does not edit read-only columns, reviewers, or while editing is disabled", async () => {
    const onSave = vi.fn();
    const { rerender } = renderWithTheme(<WideTable columns={cols} rows={rows.slice(0, 1)} rowId={(r) => r.id} onSave={onSave} />);
    await userEvent.click(screen.getByText("VIN1"));
    expect(screen.queryByRole("textbox")).toBeNull();

    rerender(<WideTable columns={cols} rows={rows.slice(0, 1)} rowId={(r) => r.id} onSave={onSave} canEdit={false} />);
    await userEvent.click(screen.getByText("CHEVY"));
    expect(screen.queryByRole("textbox")).toBeNull();

    rerender(
      <WideTable columns={cols} rows={rows.slice(0, 1)} rowId={(r) => r.id} onSave={onSave} editingDisabledReason="Editing disabled during validation" />,
    );
    await userEvent.click(screen.getByText("CHEVY"));
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("selects eligible rows only", async () => {
    const data: Row[] = [
      { id: "a", vin: "VINA", make: "FORD" },
      { id: "b", vin: "VINB", make: "FORD", dup: true },
    ];
    const onChange = vi.fn();
    renderWithTheme(
      <WideTable
        columns={cols}
        rows={data}
        rowId={(r) => r.id}
        selection={{ isSelectable: (r) => !r.dup, selected: new Set(), onChange, disabledTip: "Duplicates are skipped" }}
      />,
    );
    expect(screen.getByRole("checkbox", { name: "Select row 2" })).toBeDisabled();
    await userEvent.click(screen.getByRole("checkbox", { name: "Select row 1" }));
    expect(onChange).toHaveBeenLastCalledWith(new Set(["a"]));
    await userEvent.click(screen.getByRole("checkbox", { name: "Select all eligible rows" }));
    expect(onChange).toHaveBeenLastCalledWith(new Set(["a"]));
  });
});

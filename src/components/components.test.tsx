import { describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ListAltRoundedIcon from "@mui/icons-material/ListAltRounded";
import FolderOpenRoundedIcon from "@mui/icons-material/FolderOpenRounded";
import { renderWithTheme } from "../test/render";
import { StatusChip } from "./StatusChip";
import { StatCard } from "./StatCard";
import { PagerBar } from "./PagerBar";
import { PageHero } from "./PageHero";

describe("StatusChip", () => {
  it.each([
    [{ extraction_status: "processing", validation_status: "not_started" }, "Processing"],
    [{ extraction_status: "complete", validation_status: "not_started" }, "Extracted"],
    [{ extraction_status: "complete", validation_status: "processing" }, "Validating"],
    [{ extraction_status: "complete", validation_status: "complete" }, "Validated"],
    [{ extraction_status: "complete", validation_status: "cancelled" }, "Cancelled"],
    [{ extraction_status: "failed", validation_status: "not_started" }, "Failed"],
  ] as const)("shows %o as %s, in words and not only colour", (run, label) => {
    renderWithTheme(<StatusChip run={run} />);
    expect(screen.getByText(label)).toBeInTheDocument();
  });
});

describe("StatCard", () => {
  it("shows a skeleton until the number arrives", () => {
    const { container } = renderWithTheme(<StatCard icon={<ListAltRoundedIcon />} label="All runs" />);
    expect(screen.getByText("All runs")).toBeInTheDocument();
    expect(container.querySelector(".MuiSkeleton-root")).not.toBeNull();
  });

  it("formats numbers and shows a dash for an unknown count", () => {
    const { rerender } = renderWithTheme(<StatCard icon={<ListAltRoundedIcon />} label="All runs" value={1234} />);
    expect(screen.getByText((1234).toLocaleString())).toBeInTheDocument();
    rerender(<StatCard icon={<ListAltRoundedIcon />} label="All runs" value="—" />);
    expect(screen.getByText("—")).toBeInTheDocument();
  });

  it("is a toggle button when clickable", async () => {
    const onClick = vi.fn();
    renderWithTheme(<StatCard icon={<ListAltRoundedIcon />} label="Failed" value={3} tone="error" selected onClick={onClick} />);
    const btn = screen.getByRole("button", { name: /Failed: 3/ });
    expect(btn).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("is plain content when not clickable", () => {
    renderWithTheme(<StatCard icon={<ListAltRoundedIcon />} label="Total" value={5} />);
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("PagerBar", () => {
  const setup = (over: Partial<Parameters<typeof PagerBar>[0]> = {}) => {
    const props = { total: 60, page: 0, pageSize: 25, pageSizeOptions: [10, 25, 50, -1], noun: "runs", onPage: vi.fn(), onPageSize: vi.fn(), ...over };
    renderWithTheme(<PagerBar {...props} />);
    return props;
  };

  it("shows the range and page count", () => {
    setup({ page: 1 });
    expect(screen.getByText("Showing 26-50 of 60 runs")).toBeInTheDocument();
    expect(screen.getByText("Page 2 of 3")).toBeInTheDocument();
  });

  it("disables First/Prev on the first page and Next/Last on the last", () => {
    setup({ page: 0 });
    expect(screen.getByRole("button", { name: "First" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Prev" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next" })).toBeEnabled();
  });

  it("disables Next and Last on the last page", () => {
    setup({ page: 2 });
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Last" })).toBeDisabled();
    expect(screen.getByText("Showing 51-60 of 60 runs")).toBeInTheDocument();
  });

  it("moves between pages", async () => {
    const p = setup({ page: 1 });
    await userEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(p.onPage).toHaveBeenCalledWith(2);
    await userEvent.click(screen.getByRole("button", { name: "Last" }));
    expect(p.onPage).toHaveBeenCalledWith(2);
    await userEvent.click(screen.getByRole("button", { name: "First" }));
    expect(p.onPage).toHaveBeenCalledWith(0);
    await userEvent.click(screen.getByRole("button", { name: "Prev" }));
    expect(p.onPage).toHaveBeenCalledWith(0);
  });

  it("changes rows per page, including All", async () => {
    const p = setup();
    await userEvent.click(screen.getByRole("combobox"));
    await userEvent.click(within(screen.getByRole("listbox")).getByRole("option", { name: "All" }));
    expect(p.onPageSize).toHaveBeenCalledWith(-1);
  });

  it("handles no rows, and All on one page", () => {
    setup({ total: 0 });
    expect(screen.getByText("No runs")).toBeInTheDocument();
  });

  it("shows every row when All is chosen", () => {
    setup({ pageSize: -1 });
    expect(screen.getByText("Showing 1-60 of 60 runs")).toBeInTheDocument();
    expect(screen.getByText("Page 1 of 1")).toBeInTheDocument();
  });

  it("gives each pager its own id, so two on one page don't clash", () => {
    const props = { total: 5, page: 0, pageSize: 10, pageSizeOptions: [10], noun: "rows", onPage: vi.fn(), onPageSize: vi.fn() };
    const { container } = renderWithTheme(
      <>
        <PagerBar {...props} />
        <PagerBar {...props} />
      </>,
    );
    const ids = Array.from(container.querySelectorAll("label[for]")).map((l) => l.getAttribute("for"));
    expect(new Set(ids).size).toBe(2);
  });
});

describe("PageHero", () => {
  it("renders one H1 with the title, subtitle, meta and actions", () => {
    renderWithTheme(
      <PageHero
        icon={<FolderOpenRoundedIcon />}
        title="Sample Fleet Application.pdf"
        subtitle="VIN Validation extraction details"
        meta={<span>3 vehicles</span>}
        actions={<button type="button">View PDF</button>}
        eyebrow={<button type="button">Back to Runs</button>}
      />,
    );
    const h1s = screen.getAllByRole("heading", { level: 1 });
    expect(h1s).toHaveLength(1);
    expect(h1s[0]).toHaveTextContent("Sample Fleet Application.pdf");
    expect(screen.getByText("VIN Validation extraction details")).toBeInTheDocument();
    expect(screen.getByText("3 vehicles")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "View PDF" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Back to Runs" })).toBeInTheDocument();
  });
});

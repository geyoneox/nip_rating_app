import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import { renderWithTheme } from "../../test/render";
import { ExtractionSummary } from "./ExtractionSummary";

describe("ExtractionSummary", () => {
  it("renders nothing until extraction has finished", () => {
    const { container } = renderWithTheme(<ExtractionSummary summary={{ processed: 1, total: 5 }} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("summarises pages, parts, time and the version kept", () => {
    renderWithTheme(
      <ExtractionSummary
        summary={{
          processed: 5,
          total: 5,
          seconds: 40,
          passes: [
            { name: "AUTO", pages: 20 },
            { name: "IM", pages: 4 },
          ],
          choices: { AUTO: { chosen: "base", chosen_titles: ["AUTO", "VEH SCHED"], rows: 42 }, IM: { chosen: "revised", chosen_titles: ["IM_WKST"], rows: 18, other: "base", other_titles: ["IM"], other_rows: 6271 } },
        }}
      />,
    );
    expect(screen.getByText("Extraction read 24 pages in 5 parts in 40 s")).toBeInTheDocument();
    expect(screen.getByText("Vehicles")).toBeInTheDocument();
    expect(screen.getByText("Base kept")).toBeInTheDocument();
    expect(screen.getByText("Revised kept")).toBeInTheDocument();
    expect(screen.getByText(/18 rows from IM_WKST; the base version \(IM\) had 6271 rows/)).toBeInTheDocument();
  });

  it("shows minutes for long extractions", () => {
    renderWithTheme(<ExtractionSummary summary={{ processed: 1, total: 1, seconds: 240, passes: [] }} />);
    expect(screen.getByText(/in 4 min$/)).toBeInTheDocument();
  });

  it("lists pages that could not be read", () => {
    renderWithTheme(
      <ExtractionSummary summary={{ processed: 2, total: 2, seconds: 30, warnings: [{ pages: "12-14", pass: "DRIVERS", reason: "timed out" }] }} />,
    );
    expect(screen.getByText("Extraction finished, but some pages could not be read")).toBeInTheDocument();
    expect(screen.getByText("Pages 12-14 (DRIVERS): timed out")).toBeInTheDocument();
  });

  it("marks sample data", () => {
    renderWithTheme(<ExtractionSummary summary={{ processed: 1, total: 1, seconds: 1, mock: true }} />);
    expect(screen.getByText(/Sample data: no Gemini key is set/)).toBeInTheDocument();
  });
});

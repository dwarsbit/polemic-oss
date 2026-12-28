import { describe, expect, it } from "vitest";
import { readColumn, wraps, writeColumn } from "@/lib/table-columns";
import {
  parseTable as parseAt,
  serializeTable,
  setAlign,
  type TableGrid,
} from "@/lib/table-grid";
import {
  clearColumnWidth,
  columnWidth,
  fitToPage,
  fitToText,
  isPageWide,
  isTextWide,
  looksTooWide,
  setColumnShare,
  settleWidths,
  visibleLength,
} from "@/lib/table-width";

const LEFT = ">{\\raggedright\\arraybackslash}";
const LONG = "Readers skipped the notes when they opened in a new window";

const parseTable = (text: string) => parseAt(text, { from: 0, to: text.length });

function table(head: string, ...rows: string[]): TableGrid {
  const env = /\{(\w+\*?)\}/.exec(head)![1];
  return parseTable(`${head}\n${rows.join(" \\\\\n")} \\\\\n\\end{${env}}`)!;
}

const specs = (grid: TableGrid) => grid.columns.map((column) => column.raw);

describe("column specs", () => {
  it("reads and writes each kind of width", () => {
    for (const raw of [
      "c",
      `${LEFT}X`,
      ">{\\centering\\arraybackslash}p{0.22\\linewidth}",
      ">{\\raggedleft\\arraybackslash}p{3cm}",
    ]) {
      const { align, width } = readColumn(raw);
      expect(writeColumn(align!, width!)).toBe(raw);
    }
  });

  it("reads what others write", () => {
    expect(readColumn("X")).toEqual({ align: null, width: { kind: "rest" } });
    expect(readColumn("p{\\textwidth}").width).toEqual({ kind: "share", share: 1 });
    expect(readColumn("p{.4\\columnwidth}").width).toEqual({
      kind: "share",
      share: 0.4,
    });
    // Set in a way of its own: a width, but no alignment the grid knows.
    expect(readColumn(">{\\bfseries}p{2cm}")).toEqual({
      align: null,
      width: { kind: "fixed", length: "2cm" },
    });
    expect(readColumn("S[table-format=1.2]")).toEqual({ align: null, width: null });
  });

  it("knows which columns wrap", () => {
    expect(["l", "S", "X", "p{3cm}"].map(wraps)).toEqual([false, false, true, true]);
  });
});

describe("a column's width", () => {
  const grid = table("\\begin{tabular}{lrc}", "Study & 12 & yes", `${LONG} & 3 & no`);

  it("becomes a share of the text width, and its text again", () => {
    const set = setColumnShare(grid, 0, 0.22);
    expect(specs(set)).toEqual([`${LEFT}p{0.22\\linewidth}`, "r", "c"]);
    expect(set.env).toBe("tabular");
    expect(serializeTable(clearColumnWidth(set, 0))).toBe(serializeTable(grid));
  });

  it("stays between the smallest and the largest share", () => {
    expect(columnWidth(setColumnShare(grid, 0, 3), 0)).toEqual({
      kind: "share",
      share: 0.95,
    });
    expect(columnWidth(setColumnShare(grid, 0, -1), 0)).toEqual({
      kind: "share",
      share: 0.05,
    });
  });

  it("stays when the alignment changes", () => {
    const set = setAlign(setColumnShare(grid, 0, 0.3), 0, "c");
    expect(specs(set)[0]).toBe(">{\\centering\\arraybackslash}p{0.3\\linewidth}");
  });

  it("lets cells merged over rows wrap with it", () => {
    const merged = table(
      "\\begin{tabular}{ll}",
      `\\multirow{2}{*}{${LONG}} & a`,
      " & b",
      "c & d",
    );
    const set = setColumnShare(merged, 0, 0.3);
    expect(set.rows[0][0]).toContain("\\multirow{2}{=}");
    expect(clearColumnWidth(set, 0).rows[0][0]).toContain("\\multirow{2}{*}");
  });
});

describe("a table as wide as the page's text", () => {
  const wide = table("\\begin{tabular}[t]{llr}", `Notes & ${LONG} & 12`);

  it("lets the long columns wrap and keeps the short ones", () => {
    const fitted = fitToPage(wide);
    expect(fitted.head).toBe("\\begin{tabularx}{\\linewidth}[t]");
    expect(specs(fitted)).toEqual(["l", `${LEFT}X`, "r"]);
    expect(isPageWide(fitted)).toBe(true);
    // Written and read again, it is the same table.
    expect(specs(parseTable(serializeTable(fitted))!)).toEqual(specs(fitted));
  });

  it("always has a column that takes what is left", () => {
    const short = table("\\begin{tabular}{lr}", "Name & 12");
    expect(specs(fitToPage(short))).toEqual([`${LEFT}X`, "r"]);
    // Dragging the one that took it hands that to another.
    const dragged = setColumnShare(fitToPage(wide), 1, 0.4);
    expect(specs(dragged)).toEqual([`${LEFT}X`, `${LEFT}p{0.4\\linewidth}`, "r"]);
  });

  it("gives a long column what is left again when its width is cleared", () => {
    const fitted = fitToPage(wide);
    expect(clearColumnWidth(setColumnShare(fitted, 1, 0.4), 1).columns[1].raw).toBe(
      `${LEFT}X`,
    );
    expect(clearColumnWidth(setColumnShare(fitted, 0, 0.4), 0).columns[0].raw).toBe(
      "l",
    );
  });

  it("falls back to its text's width with no column left to stretch", () => {
    const one = table("\\begin{tabularx}{\\linewidth}{X}", "Only");
    const dragged = setColumnShare(one, 0, 0.5);
    expect(dragged.env).toBe("tabular");
    expect(settleWidths(wide)).toBe(wide);
  });

  it("wraps columns of middling text until the rest fits", () => {
    const row = Array.from({ length: 6 }, () => "Twenty letters or so").join(" & ");
    const fitted = fitToPage(table("\\begin{tabular}{llllll}", row));
    expect(specs(fitted).filter((raw) => raw.endsWith("X")).length).toBeGreaterThan(2);
  });

  it("goes back to the width of its text", () => {
    const back = fitToText(setColumnShare(fitToPage(wide), 0, 0.2));
    expect(serializeTable(back)).toBe(serializeTable(wide));
    expect(isTextWide(back)).toBe(true);
    // A length someone wrote stays.
    const own = table("\\begin{tabular}{p{3cm}l}", "a & b");
    expect(specs(fitToText(own))).toEqual(["p{3cm}", "l"]);
  });
});

describe("how wide a table looks", () => {
  it("counts the letters a command prints", () => {
    expect(visibleLength("\\textbf{ab} $x$ 5\\%")).toBe(7);
  });

  it("finds one too wide for the page, and for one column of two", () => {
    const grid = table("\\begin{tabular}{ll}", `Notes & ${LONG}`);
    expect(looksTooWide(grid)).toBe(false);
    expect(looksTooWide(grid, true)).toBe(true);
    expect(looksTooWide(table("\\begin{tabular}{ll}", `${LONG} & ${LONG}`))).toBe(true);
  });
});

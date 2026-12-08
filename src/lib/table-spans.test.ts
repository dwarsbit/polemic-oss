import { describe, expect, it } from "vitest";
import { buildCell, parseCell, withContent } from "@/lib/table-cells";
import {
  cellText,
  deleteColumn,
  deleteRow,
  expandRange,
  insertColumn,
  insertRow,
  isMerged,
  layoutTable,
  mergeCells,
  parseTable,
  serializeTable,
  setCell,
  tableAt,
  unmergeCell,
  type TableGrid,
} from "@/lib/table-grid";

function parse(lines: string[]): TableGrid {
  const source = lines.join("\n");
  const range = tableAt(source, 0);
  if (range === null) throw new Error("no table");
  const grid = parseTable(source, range);
  if (grid === null) throw new Error("not parsed");
  return grid;
}

const PLAIN = [
  "\\begin{tabular}{lrrr}",
  "  \\toprule",
  "  Country & 2023 & 2024 & Share \\\\",
  "  \\midrule",
  "  Germany & 412 & 398 & 33.2 \\\\",
  "  France  & 288 & 270 & 23.2 \\\\",
  "  \\bottomrule",
  "\\end{tabular}",
];

describe("cells", () => {
  it("reads and writes \\multicolumn and \\multirow", () => {
    expect(parseCell("\\multicolumn{2}{c}{Wave}")).toMatchObject({
      cols: 2,
      rows: 1,
      colSpec: "c",
      content: "Wave",
    });
    const both = "\\multicolumn{2}{|c|}{\\multirow[t]{3}{*}{Both {x}}}";
    expect(parseCell(both)).toMatchObject({ cols: 2, rows: 3, content: "Both {x}" });
    expect(buildCell(parseCell(both))).toBe(both);
    expect(parseCell("\\multirow{2}{3cm}[1ex]{Tall}")).toMatchObject({
      cols: 1,
      rows: 2,
      content: "Tall",
    });
    expect(buildCell(parseCell("\\multirow{2}{3cm}[1ex]{Tall}"))).toBe(
      "\\multirow{2}{3cm}[1ex]{Tall}",
    );
  });

  it("leaves cells it does not follow as they are", () => {
    expect(parseCell("\\multicolumn{n}{c}{x}")).toMatchObject({
      cols: 1,
      content: "\\multicolumn{n}{c}{x}",
    });
    expect(parseCell("\\multirow{2}{*}{a} b")).toMatchObject({ rows: 1 });
  });

  it("changes text inside the wrappers", () => {
    expect(withContent("\\multicolumn{2}{c}{Wave}", "Year")).toBe(
      "\\multicolumn{2}{c}{Year}",
    );
    expect(withContent("plain", "new")).toBe("new");
  });
});

describe("layout", () => {
  it("places merged cells and the places under a \\multirow", () => {
    const grid = parse([
      "\\begin{tabular}{lll}",
      "\\multirow{2}{*}{A} & \\multicolumn{2}{c}{B} \\\\",
      " & x & y \\\\",
      "\\end{tabular}",
    ]);
    const layout = layoutTable(grid);
    expect(layout.width).toBe(3);
    expect(layout.owner[1][0]?.content).toBe("A");
    expect(layout.cells[1][0].covered).toBe(true);
    expect(layout.owner[0][2]?.content).toBe("B");
    expect(cellText(grid, 1, 2)).toBe("y");
    expect(isMerged(grid, 1, 0)).toBe(true);
    expect(isMerged(grid, 1, 1)).toBe(false);
  });

  it("grows a range to whole merged cells", () => {
    const grid = parse([
      "\\begin{tabular}{lll}",
      "a & \\multicolumn{2}{c}{B} \\\\",
      "c & d & e \\\\",
      "\\end{tabular}",
    ]);
    expect(expandRange(grid, { r0: 1, c0: 2, r1: 0, c1: 2 })).toEqual({
      r0: 0,
      c0: 1,
      r1: 1,
      c1: 2,
    });
  });
});

describe("merging", () => {
  it("merges across columns into \\multicolumn, joining texts", () => {
    const grid = mergeCells(parse(PLAIN), { r0: 1, c0: 1, r1: 1, c1: 2 });
    expect(grid.rows[1]).toEqual(["Germany", "\\multicolumn{2}{c}{412 398}", "33.2"]);
  });

  it("merges down rows into \\multirow with an empty place below", () => {
    const grid = mergeCells(parse(PLAIN), { r0: 1, c0: 0, r1: 2, c1: 0 });
    expect(grid.rows[1][0]).toBe("\\multirow{2}{*}{Germany France}");
    expect(grid.rows[2]).toEqual(["", "288", "270", "23.2"]);
  });

  it("merges a block with \\multicolumn rows below", () => {
    const grid = mergeCells(parse(PLAIN), { r0: 1, c0: 1, r1: 2, c1: 2 });
    expect(grid.rows[1][1]).toBe(
      "\\multicolumn{2}{c}{\\multirow{2}{*}{412 398 288 270}}",
    );
    expect(grid.rows[2]).toEqual(["France", "\\multicolumn{2}{c}{}", "23.2"]);
  });

  it("keeps outer vertical rules on a merged cell", () => {
    const grid = parse([
      "\\begin{tabular}{|l|l|l|}",
      "a & b & c \\\\",
      "\\end{tabular}",
    ]);
    expect(mergeCells(grid, { r0: 0, c0: 1, r1: 0, c1: 2 }).rows[0]).toEqual([
      "a",
      "\\multicolumn{2}{c|}{b c}",
    ]);
    expect(mergeCells(grid, { r0: 0, c0: 0, r1: 0, c1: 1 }).rows[0][0]).toBe(
      "\\multicolumn{2}{|c|}{a b}",
    );
  });

  it("unmerges back to single cells, text in the first", () => {
    const merged = mergeCells(parse(PLAIN), { r0: 1, c0: 1, r1: 2, c1: 2 });
    const grid = unmergeCell(merged, 2, 2);
    expect(grid.rows[1]).toEqual(["Germany", "412 398 288 270", "", "33.2"]);
    expect(grid.rows[2]).toEqual(["France", "", "", "23.2"]);
  });

  it("edits a merged cell's text, keeping the merge", () => {
    const merged = mergeCells(parse(PLAIN), { r0: 0, c0: 1, r1: 0, c1: 2 });
    const grid = setCell(merged, 0, 2, "Wave");
    expect(grid.rows[0][1]).toBe("\\multicolumn{2}{c}{Wave}");
  });
});

describe("row and column edits with merged cells", () => {
  const merged = mergeCells(mergeCells(parse(PLAIN), { r0: 0, c0: 1, r1: 0, c1: 2 }), {
    r0: 1,
    c0: 0,
    r1: 2,
    c1: 0,
  });

  it("widens a merge when a column lands inside it", () => {
    const grid = insertColumn(merged, 2);
    expect(grid.rows[0][1]).toBe("\\multicolumn{3}{c}{2023 2024}");
    expect(grid.rows[1]).toHaveLength(5);
    expect(grid.columns).toHaveLength(5);
  });

  it("narrows a merge when one of its columns goes", () => {
    const grid = deleteColumn(merged, 1);
    expect(grid.rows[0]).toEqual(["Country", "2023 2024", "Share"]);
    expect(grid.rows[1]).toEqual(["\\multirow{2}{*}{Germany France}", "398", "33.2"]);
  });

  it("makes a \\multirow taller when a row lands inside it", () => {
    const grid = insertRow(merged, 2);
    expect(grid.rows[1][0]).toBe("\\multirow{3}{*}{Germany France}");
    expect(grid.rows[2]).toEqual(["", "", "", ""]);
  });

  it("moves a \\multirow down when its first row goes", () => {
    const grid = deleteRow(merged, 1);
    expect(grid.rows[1]).toEqual(["Germany France", "288", "270", "23.2"]);
  });

  it("makes a \\multirow shorter when a row through it goes", () => {
    const grid = deleteRow(merged, 2);
    expect(grid.rows[1][0]).toBe("Germany France");
    expect(grid.rows[1]).toEqual(["Germany France", "412", "398", "33.2"]);
    expect(serializeTable(grid)).toMatch(/Germany France & 412 +& 398 & 33\.2 \\\\/);
  });
});

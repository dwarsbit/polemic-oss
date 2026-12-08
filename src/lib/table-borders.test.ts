import { describe, expect, it } from "vitest";
import {
  detectBorders,
  headerRows,
  setBorders,
  tablePackages,
} from "@/lib/table-borders";
import {
  mergeCells,
  parseTable,
  serializeTable,
  tableAt,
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

const PLAIN = parse([
  "\\begin{tabular}{lrr}",
  "Country & 2023 & 2024 \\\\",
  "Germany & 412 & 398 \\\\",
  "\\addlinespace",
  "France & 288 & 270 \\\\",
  "\\end{tabular}",
]);

describe("borders", () => {
  it("reads the style a table has", () => {
    expect(detectBorders(PLAIN)).toBe("none");
    expect(detectBorders(setBorders(PLAIN, "booktabs"))).toBe("booktabs");
    expect(detectBorders(setBorders(PLAIN, "rows"))).toBe("rows");
    expect(detectBorders(setBorders(PLAIN, "all"))).toBe("all");
    expect(
      detectBorders(
        parse(["\\begin{tabular}{ll}", "\\hline", "a & b \\\\", "\\end{tabular}"]),
      ),
    ).toBeNull();
  });

  it("writes booktabs around the header, keeping other spacing", () => {
    expect(serializeTable(setBorders(PLAIN, "booktabs"))).toBe(
      [
        "\\begin{tabular}{lrr}",
        "  \\toprule",
        "  Country & 2023 & 2024 \\\\",
        "  \\midrule",
        "  Germany & 412  & 398 \\\\",
        "  \\addlinespace",
        "  France  & 288  & 270 \\\\",
        "  \\bottomrule",
        "\\end{tabular}",
      ].join("\n"),
    );
  });

  it("adds vertical rules for every row and column and takes them away again", () => {
    const all = setBorders(PLAIN, "all");
    expect(all.separators).toEqual(["|", "|", "|", "|"]);
    expect(all.rules.every((list) => list[0] === "\\hline")).toBe(true);
    const none = setBorders(all, "none");
    expect(none.separators).toEqual(["", "", "", ""]);
    expect(none.rules).toEqual([[], [], ["\\addlinespace"], []]);
  });

  it("puts a \\cmidrule under a merged header", () => {
    const withWave = mergeCells(
      parse([
        "\\begin{tabular}{lrr}",
        " & 2023 & 2024 \\\\",
        "Country & a & b \\\\",
        "Germany & 412 & 398 \\\\",
        "\\end{tabular}",
      ]),
      { r0: 0, c0: 1, r1: 0, c1: 2 },
    );
    expect(headerRows(withWave)).toBe(2);
    const grid = setBorders(withWave, "booktabs");
    expect(grid.rules[1]).toEqual(["\\cmidrule(lr){2-3}"]);
    expect(grid.rules[2]).toEqual(["\\midrule"]);
  });

  it("keeps the header where its \\midrule already is", () => {
    const grid = parse([
      "\\begin{tabular}{ll}",
      "\\toprule",
      "a & b \\\\",
      "c & d \\\\",
      "\\midrule",
      "e & f \\\\",
      "\\bottomrule",
      "\\end{tabular}",
    ]);
    expect(headerRows(grid)).toBe(2);
    expect(setBorders(setBorders(grid, "none"), "booktabs").rules[1]).toEqual([
      "\\midrule",
    ]);
  });

  it("matches a merged cell's own vertical rules", () => {
    const merged = mergeCells(PLAIN, { r0: 0, c0: 0, r1: 0, c1: 1 });
    expect(setBorders(merged, "all").rows[0][0]).toBe(
      "\\multicolumn{2}{|c|}{Country 2023}",
    );
    expect(setBorders(merged, "none").rows[0][0]).toBe(
      "\\multicolumn{2}{c}{Country 2023}",
    );
  });

  it("draws \\cline around a \\multirow for every row", () => {
    const merged = mergeCells(PLAIN, { r0: 1, c0: 0, r1: 2, c1: 0 });
    expect(setBorders(merged, "rows").rules[2]).toEqual([
      "\\cline{2-3}",
      "\\addlinespace",
    ]);
    expect(detectBorders(setBorders(merged, "rows"))).toBe("rows");
  });

  it("names the packages a table needs", () => {
    expect(tablePackages("\\toprule a \\\\ \\multirow{2}{*}{b}")).toEqual([
      "booktabs",
      "multirow",
    ]);
    expect(tablePackages("\\hline a \\\\")).toEqual([]);
  });
});

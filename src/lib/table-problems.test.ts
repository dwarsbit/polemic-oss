import { describe, expect, it } from "vitest";
import { findTableProblems, paperLength, tableBlocks } from "@/lib/table-problems";

const TABLE =
  "\\begin{table}\n\\begin{tabular}{l}\na \\\\\n\\end{tabular}\n\\end{table}";
const SOURCE = `Text\n% \\begin{table}\n${TABLE}\nMore\n\\begin{table*}\nb\n\\end{table*}\n`;
const textOf = (file: string) => Promise.resolve(file === "main.tex" ? SOURCE : null);

describe("tables that don't fit", () => {
  it("finds the tables of a source with their lines", () => {
    expect(tableBlocks(SOURCE)).toEqual([
      { src: TABLE, from: 3, to: 7 },
      { src: "\\begin{table*}\nb\n\\end{table*}", from: 9, to: 11 },
    ]);
  });

  it("puts what sticks out with its table", async () => {
    const found = await findTableProblems(
      [
        { file: "main.tex", from: 4, to: 6, points: 20 },
        { file: "main.tex", from: 4, to: 6, points: 51.2 },
        // Too little to see, running text and a file that is gone.
        { file: "main.tex", from: 9, to: 10, points: 1.4 },
        { file: "main.tex", from: 1, to: 1, points: 80 },
        { file: "gone.tex", from: 1, to: 1, points: 80 },
      ],
      [
        {
          severity: "warning",
          file: "main.tex",
          line: 11,
          message:
            "LaTeX Warning: Float too large for page by 120.5pt on input line 11.",
          detail: [],
        },
      ],
      textOf,
    );
    expect(found).toEqual([
      { file: "main.tex", line: 3, src: TABLE, wide: 51.2, tall: null },
      {
        file: "main.tex",
        line: 9,
        src: "\\begin{table*}\nb\n\\end{table*}",
        wide: null,
        tall: 120.5,
      },
    ]);
  });

  it("gives the length as on paper", () => {
    expect([4, 51.2, 512].map(paperLength)).toEqual(["1 mm", "1.8 cm", "18 cm"]);
  });
});

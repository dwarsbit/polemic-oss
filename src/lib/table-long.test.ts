import { describe, expect, it } from "vitest";
import { documentSetup } from "@/lib/document-setup";
import { setBorders, tablePackages } from "@/lib/table-borders";
import {
  addCaption,
  findCaption,
  fitFloat,
  floatShape,
  isLongTable,
  removeCaption,
  setFloatShape,
  setTableSize,
  tableIn,
  tableSize,
  toFloat,
  toLongTable,
} from "@/lib/table-float";
import {
  deleteColumn,
  insertColumn,
  insertRow,
  parseTable,
  serializeTable,
  tableAt,
} from "@/lib/table-grid";
import { tableBlocks } from "@/lib/table-problems";
import { fitToPage } from "@/lib/table-width";

const read = (src: string) => parseTable(src, tableAt(src, 0)!)!;

const HAND = [
  "\\begin{longtable}{lrr}",
  "  \\caption{Trials per reader}\\label{tab:trials} \\\\",
  "  \\toprule",
  "  Reader & Paper & Screen \\\\",
  "  \\midrule",
  "  \\endfirsthead",
  "  \\multicolumn{3}{l}{Table \\thetable, continued} \\\\",
  "  \\toprule",
  "  Reader & Paper & Screen \\\\",
  "  \\midrule",
  "  \\endhead",
  "  \\midrule",
  "  \\multicolumn{3}{r}{\\textit{Continued on the next page}} \\\\",
  "  \\endfoot",
  "  \\bottomrule",
  "  \\endlastfoot",
  "  P01    & 212   & 208 \\\\",
  "  P02    & 188   & 179 \\\\",
  "\\end{longtable}",
].join("\n");

const FLOAT = [
  "\\begin{table}[h]",
  "  \\centering",
  "  \\caption{Trials per reader}",
  "  \\label{tab:trials}",
  "  \\small",
  "  \\begin{tabular}{lrr}",
  "    \\toprule",
  "    Reader & Paper & Screen \\\\",
  "    \\midrule",
  "    P01    & 212   & 208 \\\\",
  "    P02    & 188   & 179 \\\\",
  "    \\bottomrule",
  "  \\end{tabular}",
  "\\end{table}",
].join("\n");

describe("a table that runs over pages", () => {
  it("is read as one table and written back the same", () => {
    const grid = read(HAND);
    expect(grid.rows).toHaveLength(3);
    expect(grid.long).toMatchObject({
      caption: "\\caption{Trials per reader}\\label{tab:trials}",
      head: 1,
      later: { intro: "\\multicolumn{3}{l}{Table \\thetable, continued} \\\\" },
      lastFoot: "",
    });
    expect(serializeTable(grid)).toBe(HAND);
  });

  it("keeps a heading of its own on the later pages", () => {
    const own = HAND.replace(
      "  Reader & Paper & Screen \\\\\n  \\midrule\n  \\endhead",
      "  R. & P. & S. \\\\\n  \\midrule\n  \\endhead",
    );
    expect(read(own).long?.later).toHaveProperty("own");
    expect(serializeTable(read(own))).toBe(own);
  });

  it("is read without any headings", () => {
    const bare = "\\begin{longtable}{ll}\n  a & b \\\\\n  c & d \\\\\n\\end{longtable}";
    expect(read(bare).long).toMatchObject({ caption: null, head: 0, later: null });
    expect(serializeTable(read(bare))).toBe(bare);
  });

  it("repeats a changed heading on every page", () => {
    const grid = read(HAND);
    grid.rows[0][1] = "Print";
    expect(serializeTable(grid).match(/Print/g)).toHaveLength(2);
  });

  it("keeps the heading when rows come and go", () => {
    expect(insertRow(read(HAND), 0).long?.head).toBe(2);
    expect(insertRow(read(HAND), 3).long?.head).toBe(1);
  });

  it("keeps lines across the whole table when columns come and go", () => {
    const wider = serializeTable(insertColumn(read(HAND), 1));
    expect(wider.match(/\\multicolumn\{4\}/g)).toHaveLength(2);
    const narrower = serializeTable(deleteColumn(read(HAND), 1));
    expect(narrower.match(/\\multicolumn\{2\}/g)).toHaveLength(2);
  });

  it("gets as wide as the page and takes other borders", () => {
    const wide = serializeTable(fitToPage(read(HAND)));
    expect(wide).toMatch(/^\\begin\{xltabular\}\{\\linewidth\}/);
    expect(tablePackages(wide)).toContain("xltabular");
    expect(tablePackages(wide)).not.toContain("tabularx");
    expect(serializeTable(read(wide))).toBe(wide);
    const boxed = serializeTable(setBorders(read(HAND), "all"));
    expect(boxed).toMatch(/\\hline\n\s*\\multicolumn\{3\}\{r\}/);
  });
});

describe("continuing a table on the next page", () => {
  const long = toLongTable(FLOAT, "Continued on the next page")!;

  it("moves the caption, the label and the size along", () => {
    expect(isLongTable(long)).toBe(true);
    expect(tableSize(long)).toBe("small");
    expect(findCaption(long)?.text).toBe("Trials per reader");
    expect(long).toContain("\\label{tab:trials}");
    expect(long.match(/Reader & Paper & Screen/g)).toHaveLength(2);
    expect(long).toContain(
      "\\midrule\n  \\multicolumn{3}{r}{\\textit{Continued on the next page}} \\\\\n  \\endfoot",
    );
    expect(tablePackages(long)).toContain("longtable");
  });

  it("goes back to one page", () => {
    expect(toFloat(long)).toBe(FLOAT.replace("[h]", "[htbp]"));
  });

  it("turns on its side with the page", () => {
    const turned = setFloatShape(long, { sideways: true });
    expect(turned).toMatch(/^\\begin\{landscape\}\n\\begin\{small\}/);
    expect(floatShape(turned)).toEqual({ sideways: true, across: false });
    expect(tablePackages(turned)).toContain("pdflscape");
    expect(setFloatShape(turned, { sideways: false })).toBe(long);
    expect(toFloat(turned)).toMatch(/^\\begin\{sidewaystable\}/);
  });

  it("changes its size and caption", () => {
    expect(setTableSize(long, "normal")).toMatch(/^\\begin\{longtable\}/);
    const bare = removeCaption(long);
    expect(findCaption(bare)).toBeNull();
    expect(bare).toContain("\\label{tab:trials}");
    expect(findCaption(addCaption(bare))?.text).toBe("");
  });

  it("still fits a step further each time", () => {
    const steps: string[] = [];
    let src = setTableSize(long, "normal");
    for (let fit = fitFloat(src, false); fit !== null; fit = fitFloat(src, false)) {
      steps.push(fit.step);
      src = fit.src;
    }
    expect(steps).toEqual(["page", "smaller", "smaller", "sideways"]);
    expect(tableIn(src)?.grid.rows).toHaveLength(3);
  });

  it("puts a note under the table in the text after it", () => {
    const noted = FLOAT.replace("\\end{table}", "  Note: per hour.\n\\end{table}");
    expect(toLongTable(noted, "")).toMatch(/\\end\{small\}\n\nNote: per hour\.$/);
  });

  it("leaves a float alone that holds more than one table", () => {
    const boxed = FLOAT.replace(
      "  \\begin{tabular}",
      "  \\resizebox{\\linewidth}{!}{\\begin{tabular}",
    ).replace("\\end{tabular}", "\\end{tabular}}");
    expect(toLongTable(boxed, "")).toBeNull();
    const two = FLOAT.replace(
      "\\end{table}",
      "  \\begin{tabular}{l}a\\end{tabular}\n\\end{table}",
    );
    expect(toLongTable(two, "")).toBeNull();
  });

  it("is found in a source with the lines it takes", () => {
    const source = `Text\n\n${long}\n\n{\\small Not a table}\n\\begin{small}Text\\end{small}`;
    expect(tableBlocks(source)).toMatchObject([{ from: 3, src: long }]);
  });
});

describe("the document around a table", () => {
  const doc = (line: string) => `\\documentclass{article}\n${line}\n`;

  it("says that a table goes on in its own language", () => {
    const words = (line: string) => documentSetup(doc(line)).continued;
    expect(words("")).toBe("Continued on the next page");
    expect(words("\\usepackage[dutch]{babel}")).toBe("Vervolg op de volgende pagina");
    expect(words("\\usepackage[ngerman,english]{babel}")).toBe(
      "Continued on the next page",
    );
    expect(words("\\usepackage[main=french,english]{babel}")).toBe(
      "Suite à la page suivante",
    );
    expect(words("\\setdefaultlanguage{spanish}")).toBe(
      "Continúa en la página siguiente",
    );
  });
});

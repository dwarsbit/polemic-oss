import { describe, expect, it } from "vitest";
import { hasTwoColumns } from "@/lib/document-setup";
import { tablePackages } from "@/lib/table-borders";
import {
  fitFloat,
  floatShape,
  setFloatShape,
  setTableSize,
  tableSize,
} from "@/lib/table-float";

const LONG = "Readers skipped the notes when they opened in a new window";
const FLOAT = [
  "\\begin{table}[h]",
  "  \\centering",
  "  \\caption{Notes}",
  "  \\begin{tabular}{lll}",
  `    ${LONG} & ${LONG} & yes \\\\`,
  "  \\end{tabular}",
  "\\end{table}",
].join("\n");

describe("a table's text size", () => {
  it("is set, changed and taken away", () => {
    const small = setTableSize(FLOAT, "small");
    expect(tableSize(small)).toBe("small");
    const smaller = setTableSize(small, "footnotesize");
    expect(tableSize(smaller)).toBe("footnotesize");
    expect(smaller).not.toContain("\\small");
    expect(setTableSize(smaller, "normal")).toBe(FLOAT);
  });
});

describe("how a table stands on the page", () => {
  it("turns sideways and back", () => {
    const turned = setFloatShape(FLOAT, { sideways: true });
    expect(turned).toMatch(/^\\begin\{sidewaystable\}/);
    expect(turned).toMatch(/\\end\{sidewaystable\}$/);
    expect(floatShape(turned)).toEqual({ sideways: true, across: false });
    expect(tablePackages(turned)).toContain("rotating");
    expect(floatShape(setFloatShape(turned, { sideways: false }))).toEqual({
      sideways: false,
      across: false,
    });
  });

  it("goes across both columns", () => {
    const across = setFloatShape(FLOAT, { across: true });
    expect(across).toMatch(/^\\begin\{table\*\}/);
    expect(across).toMatch(/\\end\{table\*\}$/);
  });

  it("knows a document in two columns", () => {
    expect(hasTwoColumns("\\documentclass[10pt,twocolumn]{article}")).toBe(true);
    expect(hasTwoColumns("\\documentclass{article}")).toBe(false);
    expect(hasTwoColumns("% \\documentclass[twocolumn]{article}")).toBe(false);
  });
});

describe("fitting a table that is too wide", () => {
  it("goes a step further each time", () => {
    const steps: string[] = [];
    let src = FLOAT;
    for (let fit = fitFloat(src, false); fit !== null; fit = fitFloat(src, false)) {
      steps.push(fit.step);
      src = fit.src;
    }
    expect(steps).toEqual(["page", "smaller", "smaller", "sideways"]);
    expect(src).toContain("\\footnotesize");
    expect(tablePackages(src)).toEqual(
      expect.arrayContaining(["tabularx", "rotating"]),
    );
  });

  it("uses both columns when one is too narrow to read it", () => {
    expect(fitFloat(FLOAT, true)?.src).toMatch(/^\\begin\{table\*\}/);
    expect(fitFloat(FLOAT, false)?.src).toMatch(/^\\begin\{table\}/);
  });
});

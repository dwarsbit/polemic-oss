import { describe, expect, it } from "vitest";
import { escapeLatex } from "@/lib/latex-text";
import { renderCellHtml } from "@/lib/table-render";

describe("a cell's LaTeX as HTML", () => {
  it("draws formatting, superscripts and escaped characters", () => {
    expect(renderCellHtml("\\textbf{Street}\\textsuperscript{a} 5\\%")).toBe(
      "<strong>Street</strong><sup>a</sup> 5%",
    );
  });

  it("draws a sign as the character it was", () => {
    for (const text of ["−3.5 ± 0.4 °C", "a\\b {c} ~ ^", "× ≤ ≥ → ✓"]) {
      expect(renderCellHtml(escapeLatex(text))).toBe(text);
    }
    expect(renderCellHtml(escapeLatex("<0.01"))).toBe("&lt;0.01");
  });
});

// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import {
  cellsFromText,
  pastedCells,
  pastedTable,
  tableFromCells,
} from "@/lib/table-paste";
import { tableIn } from "@/lib/table-float";
import { readHtmlTable } from "@/lib/table-html";

const cellsFromHtml = (html: string) => readHtmlTable(html)?.cells ?? null;

/** The rows of the table a paste becomes, as LaTeX. */
function rowsOf(html: string, text = ""): string[][] {
  return tableIn(pastedTable({ html, text }, false)!.latex)!.grid.rows;
}

/** An HTML table with one cell under a header. */
const one = (cell: string) => `<table><tr><td>Head</td></tr><tr>${cell}</tr></table>`;

// Clipboard samples, cut down from what each app puts on the clipboard.
const EXCEL_HTML = `<html xmlns:o="urn:schemas-microsoft-com:office:office"><head><style>
.xl65 {mso-number-format:"0\\.00";}</style></head><body link="#0563C1">
<table border=0 cellpadding=0 cellspacing=0 width=256 style='border-collapse:collapse'>
<!--StartFragment-->
 <tr height=20 style='height:15.0pt'>
  <td height=20 width=128 style='height:15.0pt;width:96pt'>Item</td>
  <td width=64 style='width:48pt'>Mean</td>
 </tr>
 <tr height=20 style='height:15.0pt'>
  <td height=20 style='height:15.0pt'>Trust in science</td>
  <td class=xl65 align=right>3.82</td>
 </tr>
<!--EndFragment-->
</table></body></html>`;

const SHEETS_HTML = `<meta charset="utf-8"><google-sheets-html-origin><style type="text/css"><!--td {border: 1px solid #cccccc;}--></style><table xmlns="http://www.w3.org/1999/xhtml" cellspacing="0" cellpadding="0" dir="ltr" border="1" style="table-layout:fixed;font-size:10pt"><colgroup><col width="100"/><col width="100"/></colgroup><tbody><tr style="height:21px;"><td style="overflow:hidden;padding:2px 3px 2px 3px;">Country</td><td style="overflow:hidden;" data-sheets-value="{&quot;1&quot;:2,&quot;2&quot;:&quot;Share (%)&quot;}">Share (%)</td></tr><tr style="height:21px;"><td>Germany</td><td style="text-align:right;" data-sheets-value="{&quot;1&quot;:3,&quot;3&quot;:33.2}">33.2</td></tr></tbody></table>`;

const WORD_HTML = `<html><body><!--StartFragment--><table class=MsoTableGrid border=1 cellspacing=0 cellpadding=0>
 <tr><td width=301 valign=top><p class=MsoNormal>Item<o:p></o:p></p></td>
  <td width=301 valign=top><p class=MsoNormal>Note<o:p></o:p></p></td></tr>
 <tr><td width=301 valign=top><p class=MsoNormal>Media use<o:p></o:p></p></td>
  <td width=301 valign=top><p class=MsoNormal>Two lines<br>of text<o:p></o:p></p></td></tr>
</table><!--EndFragment--></body></html>`;

describe("cellsFromHtml", () => {
  it("reads an Excel table", () => {
    expect(cellsFromHtml(EXCEL_HTML)).toEqual([
      ["Item", "Mean"],
      ["Trust in science", "3.82"],
    ]);
  });

  it("reads a Google Sheets table", () => {
    expect(cellsFromHtml(SHEETS_HTML)).toEqual([
      ["Country", "Share (%)"],
      ["Germany", "33.2"],
    ]);
  });

  it("reads a Word table, line breaks as spaces", () => {
    expect(cellsFromHtml(WORD_HTML)).toEqual([
      ["Item", "Note"],
      ["Media use", "Two lines of text"],
    ]);
  });

  it("spreads merged cells out as empty ones", () => {
    const html =
      "<table><tr><th colspan=2>Wave</th><th rowspan=2>Total</th></tr>" +
      "<tr><td>1</td><td>2</td></tr></table>";
    expect(cellsFromHtml(html)).toEqual([
      ["Wave", "", "Total"],
      ["1", "2", ""],
    ]);
  });

  it("ignores a single cell, ProseMirror's own copy and HTML without a table", () => {
    expect(cellsFromHtml("<table><tr><td>one</td></tr></table>")).toBeNull();
    expect(
      cellsFromHtml(
        '<p data-pm-slice="1 1 []"><table><tr><td>a</td><td>b</td></tr></table></p>',
      ),
    ).toBeNull();
    expect(cellsFromHtml("<p>Just text</p>")).toBeNull();
  });
});

describe("cellsFromText", () => {
  it("reads tab-separated rows, as Excel and Numbers copy them", () => {
    expect(cellsFromText("Item\tMean\r\nMedia use\t2.95\r\n")).toEqual([
      ["Item", "Mean"],
      ["Media use", "2.95"],
    ]);
  });

  it("keeps a quoted cell with a line break as one cell", () => {
    expect(cellsFromText('Item\tNote\nMedia use\t"Two\nlines"\n')).toEqual([
      ["Item", "Note"],
      ["Media use", "Two\nlines"],
    ]);
  });

  it("ignores one line, ragged rows and text without tabs", () => {
    expect(cellsFromText("a\tb")).toBeNull();
    expect(cellsFromText("\tindented\ncode\n\t\tmore")).toBeNull();
    expect(cellsFromText("one\ntwo")).toBeNull();
  });
});

describe("formatting", () => {
  it("keeps bold, italics, underline, superscripts and subscripts", () => {
    const html = one(
      "<td><b>Bold</b> <i>slanted</i> <u>under</u> Street<sup>a</sup> CO<sub>2</sub></td>",
    );
    expect(rowsOf(html)[1][0]).toBe(
      "\\textbf{Bold} \\textit{slanted} \\underline{under} Street\\textsuperscript{a} CO\\textsubscript{2}",
    );
  });

  it("puts pieces that look the same in one command", () => {
    const html = one("<td><b>1</b><b>,204 </b><b>km<sup>2</sup></b> wide</td>");
    expect(rowsOf(html)[1][0]).toBe("\\textbf{1,204 km\\textsuperscript{2}} wide");
  });

  it("reads Excel's classes and the pieces of its cells", () => {
    const html = `<html><head><style><!--
      td {font-weight:400; mso-ignore:padding;}
      .xl66 {mso-style-parent:style0; font-weight:700; text-align:center;}
      .font5 {color:black; font-style:italic;}
      --></style></head><body><table>
      <!--StartFragment-->
      <tr><td class=xl66>Site</td><td class=xl66>p</td></tr>
      <tr><td>Street<font class="font5"><sup>a</sup></font></td><td align=right>0.03*</td></tr>
      <!--EndFragment-->
      <![if supportMisalignedColumns]>
      <tr height=0 style='display:none'><td width=64></td><td width=64></td></tr>
      <![endif]></table></body></html>`;
    expect(rowsOf(html)).toEqual([
      ["\\textbf{Site}", "\\textbf{p}"],
      ["Street\\textit{\\textsuperscript{a}}", "0.03*"],
    ]);
  });

  it("isn't fooled by the weights Word writes for other scripts", () => {
    const html = one(
      "<td><p class=MsoNormal align=center style='text-align:center'><b style='mso-bidi-font-weight:normal'><span>Mean</span></b><o:p></o:p></p></td>",
    );
    expect(rowsOf(html)[1][0]).toBe("\\textbf{Mean}");
    // And Google Docs wraps everything in a <b> that isn't bold.
    expect(
      rowsOf(`<b style="font-weight:normal;">${one("<td>Mean</td>")}</b>`)[1][0],
    ).toBe("Mean");
  });

  it("keeps merged cells, with a line under a merged heading", () => {
    const html =
      "<table><tr><th rowspan=2>Site</th><th colspan=2>Difference</th></tr>" +
      "<tr><td>Day</td><td>Night</td></tr>" +
      "<tr><td>Park</td><td>1.9</td><td>3.5</td></tr></table>";
    const { latex, packages } = pastedTable({ html, text: "" }, false)!;
    expect(latex).toContain("\\multirow{2}{*}{Site}");
    expect(latex).toContain("\\multicolumn{2}{c}{Difference}");
    expect(latex).toContain("\\cmidrule(lr){2-3}");
    expect(packages).toEqual(["booktabs", "multirow"]);
  });

  it("lines columns up as the cells say, and numbers to the right", () => {
    const html =
      "<table><tr><td>a</td><td>b</td><td>c</td></tr>" +
      "<tr><td align=center>x</td><td>−3.5 ± 0.4</td><td style='text-align:right'>n/a</td></tr></table>";
    expect(
      tableIn(pastedTable({ html, text: "" }, false)!.latex)!.grid.columns.map(
        (column) => column.raw,
      ),
    ).toEqual(["c", "r", "r"]);
  });

  it("writes signs pdfLaTeX has no letter for as math", () => {
    const html = one("<td>−3.5 ± 0.4 °C, &lt;0.01, χ² ≥ 2, Αθήνα</td>");
    expect(rowsOf(html)[1][0]).toBe(
      "$-$3.5 $\\pm$ 0.4 $^\\circ$C, $<$0.01, $\\chi$² $\\geq$ 2, Αθήνα",
    );
  });

  it("keeps the [ and * that start a row out of the line end before it", () => {
    expect(rowsOf(one("<td>[1.2, 3.4]</td>"))[1][0]).toBe("{[}1.2, 3.4]");
    expect(rowsOf(one("<td>*p &lt; .05</td>"))[1][0]).toBe("{*}p $<$ .05");
  });

  it("takes the LaTeX of a formula on a web page", () => {
    const katex =
      '<span class="katex"><span class="katex-mathml"><math><semantics><mrow><mi>x</mi></mrow><annotation encoding="application/x-tex">x^2</annotation></semantics></math></span><span class="katex-html">x2</span></span>';
    expect(rowsOf(one(`<td>About ${katex}</td>`))[1][0]).toBe("About $x^2$");
  });

  it("offers the table without formatting only when that differs", () => {
    const plain = pastedTable({ html: EXCEL_HTML, text: "" }, false)!;
    expect(plain.plainLatex).toBeNull();
    const bold = pastedTable({ html: one("<td><b>3.5</b></td>"), text: "" }, false)!;
    expect(bold.latex).toContain("\\textbf{3.5}");
    expect(bold.plainLatex).not.toContain("\\textbf");
  });

  it("wraps long text from the start", () => {
    const long = "Readers skipped the notes when they opened in a new window";
    const html = `<table><tr><td>Study</td><td>Result</td><td>Note</td></tr><tr><td>A</td><td>${long}</td><td>${long}</td></tr></table>`;
    const wide = pastedTable({ html, text: "" }, false)!;
    expect(wide.latex).toContain("\\begin{tabularx}{\\linewidth}");
    expect(wide.packages).toContain("tabularx");
    expect(pastedTable({ html, text: "" }, true)!.latex).toMatch(/^\\begin\{table\*\}/);
  });
});

describe("text around a table", () => {
  const table = "<table><tr><td>a</td><td>b</td></tr></table>";

  it("takes Word's caption without its number", () => {
    const html = `<p class=MsoCaption>Table 3: Results &amp; notes</p>${table}<p>&nbsp;</p>`;
    expect(pastedTable({ html, text: "" }, false)!.latex).toContain(
      "\\caption{Results \\& notes}",
    );
  });

  it("leaves a paste with more text to the editor, so none goes missing", () => {
    expect(
      pastedTable({ html: `<p>One.</p>${table}<p>Two.</p>`, text: "" }, false),
    ).toBeNull();
  });
});

describe("Markdown and CSV", () => {
  it("reads a Markdown table with its alignment and formatting", () => {
    const text = [
      "| Site | Night | Note |",
      "|:-----|:-----:|------|",
      "| **Park** | −3.5 | *cool* \\| `x_1` |",
      "| Street | 1.85 | $x^2$ & [more](https://example.org) |",
    ].join("\n");
    const { latex, plainLatex } = pastedTable({ html: "", text }, false)!;
    const { grid } = tableIn(latex)!;
    expect(grid.columns.map((column) => column.raw)).toEqual(["l", "c", "l"]);
    expect(grid.rows.slice(1)).toEqual([
      ["\\textbf{Park}", "$-$3.5", "\\textit{cool} | \\texttt{x\\_1}"],
      ["Street", "1.85", "$x^2$ \\& more"],
    ]);
    expect(tableIn(plainLatex!)!.grid.rows[1]).toEqual([
      "Park",
      "$-$3.5",
      "cool | x\\_1",
    ]);
  });

  it("keeps the stars after a number", () => {
    const text = "| p | q |\n|---|---|\n| 0.03* | 0.01** |";
    expect(
      tableIn(pastedTable({ html: "", text }, false)!.latex)!.grid.rows[1],
    ).toEqual(["0.03*", "0.01**"]);
  });

  it("reads comma and semicolon separated values", () => {
    expect(rowsOf("", 'Site,Night\nPark,3.5\n"Street, north",1.85')).toEqual([
      ["Site", "Night"],
      ["Park", "3.5"],
      ["Street, north", "1.85"],
    ]);
    expect(rowsOf("", "Site;Night\nPark;3,5")[1]).toEqual(["Park", "3,5"]);
  });

  it("leaves text and code alone", () => {
    for (const text of [
      "First, some text\nSecond, some more",
      "Yes,no\nMaybe,later",
      "f(a,b,c);\ng(a,b,c) = 3;",
      "a | b\nc | d",
      "\\cite{a,b}\n\\cite{c,d}",
      "one,2",
    ])
      expect(pastedTable({ html: "", text }, false)).toBeNull();
  });
});

describe("pastedCells", () => {
  const cells = (html: string, text: string, own = "") =>
    pastedCells({ html, text }, own);

  it("prefers the HTML table to the text, with its formatting", () => {
    expect(cells(one("<td><b>x</b></td>"), "Head\nx")).toEqual([
      ["Head"],
      ["\\textbf{x}"],
    ]);
  });

  it("falls back to the text, escaped", () => {
    expect(cells("", "a\tb\nc\t5%\n")).toEqual([
      ["a", "b"],
      ["c", "5\\%"],
    ]);
  });

  it("takes cells copied from another table as they are", () => {
    expect(cells("", "\\textbf{a}\tb", "\\textbf{a}\tb")).toEqual([
      ["\\textbf{a}", "b"],
    ]);
  });

  it("leaves one line of text to the cell", () => {
    expect(cells("", "3.5\n")).toBeNull();
  });
});

describe("tableFromCells", () => {
  it("writes a booktabs float with an empty caption and escaped cells", () => {
    const src = tableFromCells([
      ["Item", "Share (%)"],
      ["R&D", "33.2"],
      ["Media_use", "2.95"],
    ]);
    expect(src).toMatch(/^\\begin\{table\}\[htbp\]/);
    expect(src).toContain("\\caption{}");
    expect(src.indexOf("\\caption{}")).toBeLessThan(src.indexOf("\\begin{tabular}"));
    expect(src).toContain("\\begin{tabular}{lr}");
    expect(src).toContain("Share (\\%)");
    expect(src).toContain("R\\&D");
    expect(src).toContain("Media\\_use");
    expect(src).toContain("\\toprule");
    expect(src).toContain("\\midrule");
    expect(src).toContain("\\bottomrule");
    expect(tableIn(src)?.grid.rows).toHaveLength(3);
  });
});

// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import {
  cellsFromHtml,
  cellsFromText,
  pastedCells,
  tableFromCells,
} from "@/lib/table-paste";
import { tableIn } from "@/lib/table-float";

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

describe("pastedCells", () => {
  it("prefers the HTML table to the text", () => {
    expect(
      pastedCells({ html: SHEETS_HTML, text: "Country\tShare (%)\nGermany\t33.2" }),
    ).toEqual([
      ["Country", "Share (%)"],
      ["Germany", "33.2"],
    ]);
  });

  it("falls back to the text", () => {
    expect(pastedCells({ html: "", text: "a\tb\nc\td" })).toEqual([
      ["a", "b"],
      ["c", "d"],
    ]);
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

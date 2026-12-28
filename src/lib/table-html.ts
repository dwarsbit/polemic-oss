/**
 * A table on the clipboard as Excel, Word, Numbers, Google Sheets or a
 * web page puts it there: HTML, with its merged cells, alignment, bold,
 * italics, underline, superscripts and subscripts.
 */

import { allNumeric, escapeLatex, guardCell } from "@/lib/latex-text";
import { headerRows, setBorders } from "@/lib/table-borders";
import { buildCell } from "@/lib/table-cells";
import type { Align } from "@/lib/table-columns";
import type { TableGrid } from "@/lib/table-grid";

/** How a piece of text looks. */
interface Look {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  raised: "" | "sup" | "sub";
}

interface Run {
  text: string;
  look: Look;
  /** The text is LaTeX already: a formula of a web page. */
  latex: boolean;
}

interface HtmlCell {
  row: number;
  col: number;
  rows: number;
  cols: number;
  latex: string;
  /** Its text without formatting. */
  text: string;
  align: Align | null;
}

export interface HtmlTable {
  grid: TableGrid;
  /** The one line around the table, such as Word's caption; "" without. */
  caption: string;
  /** The cells' text without formatting, merged cells spread out. */
  cells: string[][];
}

const PLAIN: Look = { bold: false, italic: false, underline: false, raised: "" };

/** CSS declarations by name. Word writes `mso-bidi-font-weight` beside
 *  the real one, so names are compared whole. */
function declarations(css: string): Map<string, string> {
  const found = new Map<string, string>();
  for (const part of css.split(";")) {
    const at = part.indexOf(":");
    if (at === -1) continue;
    found.set(part.slice(0, at).trim().toLowerCase(), part.slice(at + 1).trim());
  }
  return found;
}

/** What the document's classes set: Excel and Word keep it there. */
function classStyles(doc: Document): Map<string, string> {
  const styles = new Map<string, string>();
  for (const sheet of Array.from(doc.querySelectorAll("style"))) {
    const css = (sheet.textContent ?? "").replace(/<!--|-->|\/\*[\s\S]*?\*\//g, "");
    for (const [, selector, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      for (const [, name] of selector.matchAll(/\.([\w-]+)\s*(?=,|$)/g))
        styles.set(name, `${styles.get(name) ?? ""};${body}`);
    }
  }
  return styles;
}

class Styles {
  private classes: Map<string, string>;
  constructor(doc: Document) {
    this.classes = classStyles(doc);
  }

  of(element: Element): Map<string, string> {
    const own = Array.from(element.classList, (name) => this.classes.get(name) ?? "");
    return declarations([...own, element.getAttribute("style") ?? ""].join(";"));
  }

  look(element: Element, around: Look): Look {
    const css = this.of(element);
    const tag = element.tagName.toLowerCase();
    const weight = css.get("font-weight");
    const slant = css.get("font-style");
    const line = css.get("text-decoration") ?? css.get("text-decoration-line");
    const raise = css.get("vertical-align");
    return {
      bold:
        weight === undefined
          ? around.bold || tag === "b" || tag === "strong"
          : /^bold/.test(weight) || Number(weight) >= 600,
      italic:
        slant === undefined
          ? around.italic || tag === "i" || tag === "em"
          : /^(italic|oblique)/.test(slant),
      // A link is underlined everywhere on the web: that isn't emphasis.
      underline:
        tag !== "a" &&
        (line === undefined
          ? around.underline || tag === "u"
          : /underline/.test(line) && element.closest("a") === null),
      raised:
        tag === "sup" || raise === "super"
          ? "sup"
          : tag === "sub" || raise === "sub"
            ? "sub"
            : around.raised,
    };
  }

  align(element: Element): Align | null {
    const value =
      this.of(element).get("text-align") ?? element.getAttribute("align") ?? "";
    const m = /^(left|start|center|right|end)$/i.exec(value.trim());
    if (m === null) return null;
    const word = m[1].toLowerCase();
    return word === "center" ? "c" : word === "right" || word === "end" ? "r" : "l";
  }
}

const HIDDEN = new Set(["style", "script", "title", "meta", "link"]);
const BLOCKS = new Set(["p", "div", "li", "br"]);

/** The text of a cell in pieces that look the same. */
function runsIn(cell: Element, styles: Styles, start: Look): Run[] {
  const runs: Run[] = [];
  const add = (text: string, look: Look, latex = false) => {
    if (text !== "") runs.push({ text, look, latex });
  };
  const walk = (node: Node, look: Look) => {
    if (node.nodeType === 3) {
      add((node.textContent ?? "").replace(/\s+/g, " "), look);
      return;
    }
    if (node.nodeType !== 1) return;
    const element = node as Element;
    const tag = element.tagName.toLowerCase();
    if (HIDDEN.has(tag)) return;
    // A formula drawn by KaTeX or MathJax carries its LaTeX.
    const formula = element.matches(".katex, math, mjx-container")
      ? element.querySelector('annotation[encoding="application/x-tex"]')?.textContent
      : null;
    if (formula) {
      add(`$${formula.trim()}$`, PLAIN, true);
      return;
    }
    const inside = styles.look(element, look);
    for (const child of Array.from(element.childNodes)) walk(child, inside);
    if (BLOCKS.has(tag)) add(" ", look);
  };
  for (const child of Array.from(cell.childNodes)) walk(child, start);
  // One space where pieces meet, none at the ends; a space looks like
  // the piece before it, so it doesn't split one in two.
  const kept: Run[] = [];
  for (const run of runs) {
    const last = kept[kept.length - 1];
    let { text } = run;
    if (!run.latex && (last === undefined || last.text.endsWith(" ")))
      text = text.replace(/^ /, "");
    if (text === "") continue;
    kept.push({ ...run, text, look: text === " " ? last.look : run.look });
  }
  const last = kept[kept.length - 1];
  if (last !== undefined) last.text = last.text.replace(/ $/, "");
  return kept;
}

const WRAPS: [
  same: (look: Look) => string | boolean,
  wrap: (inner: string, look: Look) => string,
][] = [
  [(look) => look.bold, (inner) => `\\textbf{${inner}}`],
  [(look) => look.italic, (inner) => `\\textit{${inner}}`],
  [(look) => look.underline, (inner) => `\\underline{${inner}}`],
  [
    (look) => look.raised,
    (inner, look) =>
      look.raised === "sup"
        ? `\\textsuperscript{${inner}}`
        : `\\textsubscript{${inner}}`,
  ],
];

/** Pieces of text as LaTeX, the ones that look the same in one command. */
function runsToLatex(runs: Run[], level = 0): string {
  if (level === WRAPS.length) {
    // Plain text in one go: a sign and its number may be two pieces.
    let out = "";
    let text = "";
    for (const run of runs) {
      if (!run.latex) {
        text += run.text;
        continue;
      }
      out += escapeLatex(text) + run.text;
      text = "";
    }
    return out + escapeLatex(text);
  }
  const [same, wrap] = WRAPS[level];
  let out = "";
  for (let from = 0; from < runs.length;) {
    let to = from + 1;
    while (to < runs.length && same(runs[to].look) === same(runs[from].look)) to++;
    const inner = runsToLatex(runs.slice(from, to), level + 1);
    const text = inner.trim();
    if (!same(runs[from].look) || text === "") out += inner;
    else {
      const at = inner.indexOf(text);
      const wrapped = wrap(text, runs[from].look);
      out += inner.slice(0, at) + wrapped + inner.slice(at + text.length);
    }
    from = to;
  }
  return out;
}

const isCell = (element: Element) => /^t[dh]$/i.test(element.tagName);

/** The table's cells at their places. */
function readCells(
  table: Element,
  styles: Styles,
): { cells: HtmlCell[]; rows: number } {
  const rows = Array.from(table.querySelectorAll("tr")).filter(
    (row) =>
      row.closest("table") === table &&
      // Excel and Word add a hidden row that only sets the widths.
      styles.of(row).get("display") !== "none" &&
      Array.from(row.children).some(isCell),
  );
  const cells: HtmlCell[] = [];
  const taken = new Set<string>();
  rows.forEach((row, r) => {
    const look = styles.look(row, PLAIN);
    let c = 0;
    for (const element of Array.from(row.children).filter(isCell)) {
      while (taken.has(`${r},${c}`)) c++;
      const span = (name: string) =>
        Math.min(1000, Math.max(1, Number(element.getAttribute(name)) || 1));
      const cols = span("colspan");
      const down = Math.min(span("rowspan"), rows.length - r);
      for (let dr = 0; dr < down; dr++)
        for (let dc = 0; dc < cols; dc++) taken.add(`${r + dr},${c + dc}`);
      const runs = runsIn(element, styles, styles.look(element, look));
      cells.push({
        row: r,
        col: c,
        rows: down,
        cols,
        latex: guardCell(runsToLatex(runs)),
        text: runs.map((run) => run.text).join(""),
        // Word aligns the paragraph in the cell.
        align:
          styles.align(element) ??
          Array.from(element.querySelectorAll("p, div"))
            .map((block) => styles.align(block))
            .find((align) => align !== null) ??
          styles.align(row),
      });
      c += cols;
    }
  });
  return { cells, rows: rows.length };
}

/** Leaves out rows with nothing in them that no merged cell runs through. */
function withoutEmptyRows(cells: HtmlCell[], count: number): HtmlCell[] {
  const used = new Set<number>();
  for (const cell of cells) {
    if (cell.text === "" && cell.rows === 1) continue;
    for (let r = cell.row; r < cell.row + cell.rows; r++) used.add(r);
  }
  const place = new Map<number, number>();
  for (let r = 0; r < count; r++) if (used.has(r)) place.set(r, place.size);
  return cells
    .filter((cell) => used.has(cell.row))
    .map((cell) => ({ ...cell, row: place.get(cell.row)! }));
}

/** The grid that holds the cells, without lines yet. */
function gridOf(cells: HtmlCell[], width: number, height: number): TableGrid {
  // Which cell starts in, or runs through, each row and column.
  const starts = new Map<string, HtmlCell>();
  for (const cell of cells)
    for (let r = cell.row; r < cell.row + cell.rows; r++)
      starts.set(`${r},${cell.col}`, cell);
  const rows = Array.from({ length: height }, (_, r) => {
    const row: string[] = [];
    for (let c = 0; c < width;) {
      const cell = starts.get(`${r},${c}`);
      // A row under a merged cell keeps an empty place for it.
      row.push(
        cell === undefined
          ? ""
          : buildCell({
              cols: cell.cols,
              rows: cell.row === r ? cell.rows : 1,
              colSpec: cell.cols > 1 ? (cell.align ?? "c") : null,
              multirow: null,
              content: cell.row === r ? cell.latex : "",
            }),
      );
      c += cell?.cols ?? 1;
    }
    return row;
  });
  return {
    head: "\\begin{tabular}",
    env: "tabular",
    columns: Array.from({ length: width }, () => ({ raw: "l", align: "l" as const })),
    separators: Array.from({ length: width + 1 }, () => ""),
    rows,
    rowEnds: rows.map(() => "\\\\"),
    rules: Array.from({ length: height + 1 }, () => []),
    hasSpans: cells.some((cell) => cell.cols > 1 || cell.rows > 1),
    indent: "  ",
    long: null,
  };
}

/** A column lines up as most of its cells say, or as their text asks:
 *  numbers to the right. */
function columnAlign(cells: HtmlCell[]): Align {
  const count = (align: Align) => cells.filter((cell) => cell.align === align).length;
  const said = (["l", "c", "r"] as const).find(
    (align) => count(align) > cells.length / 2,
  );
  return said ?? (allNumeric(cells.map((cell) => cell.text)) ? "r" : "l");
}

/** The text around the table in lines, the table itself left out. */
function linesAround(table: Element): string[] {
  const parts: string[] = [];
  const walk = (node: Node) => {
    if (node === table) return;
    if (node.nodeType === 3) parts.push((node.textContent ?? "").replace(/\s+/g, " "));
    if (node.nodeType !== 1) return;
    const tag = (node as Element).tagName.toLowerCase();
    if (HIDDEN.has(tag)) return;
    for (const child of Array.from(node.childNodes)) walk(child);
    if (BLOCKS.has(tag) || /^(h\d|td|tr|table)$/.test(tag)) parts.push("\n");
  };
  walk(table.ownerDocument.body);
  return parts
    .join("")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");
}

/** The one table of a paste; null without one, with a single cell, or
 *  when it stands among other text, which would go missing. */
export function readHtmlTable(html: string): HtmlTable | null {
  if (!/<table[\s>]/i.test(html)) return null;
  // ProseMirror's own copy: the editor pastes its nodes itself.
  if (html.includes("data-pm-slice")) return null;
  const doc = new DOMParser().parseFromString(html, "text/html");
  const table = doc.querySelector("table");
  if (table === null) return null;
  const around = linesAround(table);
  if (around.length > 1 || (around[0]?.length ?? 0) > 300) return null;

  const styles = new Styles(doc);
  const read = readCells(table, styles);
  const cells = withoutEmptyRows(read.cells, read.rows);
  const width = Math.max(0, ...cells.map((cell) => cell.col + cell.cols));
  const height = Math.max(0, ...cells.map((cell) => cell.row + cell.rows));
  if (width * height < 2) return null;

  const grid = gridOf(cells, width, height);
  const header = headerRows(grid);
  grid.columns = grid.columns.map((_, c) => {
    const body = cells.filter(
      (cell) =>
        cell.col === c && cell.cols === 1 && cell.row >= header && cell.text !== "",
    );
    const align = columnAlign(body);
    return { raw: align, align };
  });
  const plain = Array.from({ length: height }, () =>
    Array.from({ length: width }, () => ""),
  );
  for (const cell of cells) plain[cell.row][cell.col] = cell.text;
  return {
    grid: setBorders(grid, "booktabs"),
    // LaTeX numbers the tables itself.
    caption: (around[0] ?? "").replace(/^\p{L}+\.?\s+\d+(?:\.\d+)*\s*[.:]\s*/u, ""),
    cells: plain,
  };
}

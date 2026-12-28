/**
 * A table cell's LaTeX as HTML for the Visual face: bold, italics,
 * underline, inline math and the escaped characters. Anything else
 * shows as its source, so nothing in the cell goes missing.
 */

import { renderMathHtml } from "@/lib/visual/math-render";
import { signOf } from "@/lib/latex-text";
import { group } from "@/lib/table-cells";

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Text commands drawn as an HTML element. */
const STYLES: Record<string, [string, string]> = {
  textbf: ["<strong>", "</strong>"],
  bfseries: ["<strong>", "</strong>"],
  textit: ["<em>", "</em>"],
  emph: ["<em>", "</em>"],
  textsl: ["<em>", "</em>"],
  underline: ["<u>", "</u>"],
  texttt: ['<code class="vis-cell-tt">', "</code>"],
  textsc: ['<span class="vis-cell-sc">', "</span>"],
  textsuperscript: ["<sup>", "</sup>"],
  textsubscript: ["<sub>", "</sub>"],
  textrm: ["<span>", "</span>"],
  textsf: ["<span>", "</span>"],
  textup: ["<span>", "</span>"],
  mbox: ["<span>", "</span>"],
  makecell: ["<span>", "</span>"],
};

/** Escaped characters and their text. */
const SYMBOLS: Record<string, string> = {
  "\\%": "%",
  "\\&": "&",
  "\\_": "_",
  "\\#": "#",
  "\\$": "$",
  "\\{": "{",
  "\\}": "}",
  "\\textbackslash{}": "\\",
  "\\textasciitilde{}": "~",
  "\\textasciicircum{}": "^",
  "\\ldots": "…",
  "\\dots": "…",
  "\\textdegree{}": "°",
  "\\textdegree": "°",
  "\\textpm{}": "±",
  "\\texttimes{}": "×",
  "\\textendash": "–",
  "\\textemdash": "—",
  "---": "—",
  "--": "–",
  "``": "“",
  "''": "”",
  "\\,": " ",
  "\\ ": " ",
  "\\\\": " ",
  "\\newline": " ",
};

/** The cell's LaTeX as HTML. */
export function renderCellHtml(latex: string): string {
  let out = "";
  let i = 0;
  const text = latex.trim();
  while (i < text.length) {
    const ch = text[i];
    if (ch === "$") {
      const display = text[i + 1] === "$";
      const open = display ? 2 : 1;
      const close = text.indexOf(display ? "$$" : "$", i + open);
      if (close !== -1) {
        const body = text.slice(i + open, close);
        // A lone sign is drawn in the letters around it.
        const sign = signOf(body);
        const html =
          sign === null ? renderMathHtml(`$${body}$`, false) : escapeHtml(sign);
        out +=
          html ??
          `<span class="vis-cell-src">${escapeHtml(text.slice(i, close + open))}</span>`;
        i = close + open;
        continue;
      }
    }
    if (ch === "\\" || ch === "-" || ch === "`" || ch === "'") {
      const symbol = Object.keys(SYMBOLS).find((key) => text.startsWith(key, i));
      if (symbol !== undefined) {
        out += escapeHtml(SYMBOLS[symbol]);
        i += symbol.length;
        continue;
      }
    }
    if (ch === "\\") {
      const cmd = /^\\([a-zA-Z]+)\*?/.exec(text.slice(i));
      const style = cmd === null ? undefined : STYLES[cmd[1]];
      if (cmd !== null && style !== undefined) {
        const arg = group(text, i + cmd[0].length);
        if (arg !== null) {
          out += style[0] + renderCellHtml(arg.inner) + style[1];
          i = arg.end;
          continue;
        }
        // A switch like \bfseries: it styles the rest of the cell.
        if (cmd[1] === "bfseries") {
          out += style[0] + renderCellHtml(text.slice(i + cmd[0].length)) + style[1];
          break;
        }
      }
      // Anything else shows as its source.
      const word = cmd?.[0] ?? text.slice(i, i + 2);
      out += `<span class="vis-cell-src">${escapeHtml(word)}</span>`;
      i += word.length;
      continue;
    }
    if (ch === "~") {
      out += "&nbsp;";
      i++;
      continue;
    }
    if (ch === "{" || ch === "}") {
      i++;
      continue;
    }
    out += escapeHtml(ch);
    i++;
  }
  return out;
}

// A sheet as LaTeX for a paper: text, formulas with their answers, and plots with pgfplots.

import type { Curve } from "./curve";
import type { Look } from "./draw";
import type { PlotBlock, Sheet } from "./model";
import { picture, plainOf } from "./plot";
import type { Results } from "./run";
import { rangeTree } from "./ranges";
import type { Answer } from "./task";
import type { Tree } from "./tree";
import { writeName, writeNumber, writeTex } from "./write";

/** An answer as LaTeX, with the number behind it. Null when there is nothing to write. */
export function answerTex(
  answer: Answer,
): { exact: string; approx: string | null } | null {
  switch (answer.kind) {
    case "value":
      return {
        exact: `${writeTex(answer.tree)}${answer.plusC ? "+C" : ""}`,
        approx: answer.approx === null ? null : approxTex(answer.approx),
      };
    case "solutions": {
      const { names, found, approx } = answer;
      if (found.length === 0) return null;
      const rows = found.map((values) =>
        values
          .map(
            (one, n) =>
              `${writeName(names[n])}${isLong(one) ? `\\approx ${approxTex(one)}` : `=${writeTex(one)}`}`,
          )
          .join(",\\; "),
      );
      const numbers = approx.flat().filter((one): one is number => one !== null);
      return {
        exact: rows.join("\\quad\\text{or}\\quad "),
        approx:
          answer.whole || numbers.length === 0
            ? null
            : approx
                .map((values, r) =>
                  values
                    .map((one, n) =>
                      one === null ? writeTex(found[r][n]) : approxTex(one),
                    )
                    .join(",\\; "),
                )
                .join("\\quad\\text{or}\\quad "),
      };
    }
    case "ranges":
      return {
        exact: answer.ranges
          .map((range) => writeTex(rangeTree(answer.name, range)))
          .join("\\quad\\text{or}\\quad "),
        approx: null,
      };
    case "function":
      return {
        exact: `${writeName(answer.of)}(${writeName(answer.by)})=${writeTex(answer.tree)}`,
        approx: null,
      };
    default:
      return null;
  }
}

/** A number that came out of a computation, such as 0.739085133215, rather than 0.25. */
const isLong = (tree: Tree): tree is number =>
  typeof tree === "number" && Math.abs(tree - Number(tree.toFixed(6))) > 1e-10;

/** Four decimals for small numbers, four digits for others: 0.0884, 14.18, 1234.6. */
export function approxTex(value: number): string {
  const size = Math.abs(value);
  if (size !== 0 && (size < 1e-3 || size >= 1e7)) {
    const [base, power] = value.toExponential(3).split("e");
    return `${Number(base)}\\cdot 10^{${Number(power)}}`;
  }
  return writeNumber(Number(value.toFixed(size < 10 ? 4 : size < 1000 ? 2 : 1)));
}

const SPECIAL: Record<string, string> = {
  "\\": "\\textbackslash{}",
  "~": "\\textasciitilde{}",
  "^": "\\textasciicircum{}",
};
/** Plain text for LaTeX. What stands between dollar signs is a formula already. */
export const textTex = (text: string): string =>
  text
    .split(/(\$[^$\n]+\$)/)
    .map((part, n) =>
      n % 2 === 1
        ? part
        : part.replace(/[\\~^&%$#_{}]/g, (sign) => SPECIAL[sign] ?? `\\${sign}`),
    )
    .join("");

/** Signs in our own labels that a font for text may lack. */
const labelTex = (text: string): string =>
  textTex(text).replace(/[−π]/g, (sign) => (sign === "−" ? "$-$" : "$\\pi$"));

export function sheetTex(sheet: Sheet, results: Results, look: Look): string {
  const out: string[] = [];
  for (const block of sheet.blocks) {
    const result = results.get(block.id);
    if (block.kind === "text") {
      if (block.text.trim()) out.push(textTex(block.text.trim()));
    } else if (block.kind === "math") {
      if (!block.tex.trim()) continue;
      const answer =
        result?.kind === "math" && result.answer ? answerTex(result.answer) : null;
      const isValue = result?.kind === "math" && result.answer?.kind === "value";
      if (!answer) out.push(`\\[ ${block.tex.trim()} \\]`);
      else {
        const number = answer.approx ? ` \\approx ${answer.approx}` : "";
        out.push(
          isValue
            ? `\\[ ${block.tex.trim()} = ${answer.exact}${number} \\]`
            : `\\begin{gather*}\n  ${block.tex.trim()} \\\\\n  ${answer.exact}${number}\n\\end{gather*}`,
        );
      }
    } else if (block.kind === "check") {
      const lines = block.lines.map((one) => one.trim()).filter(Boolean);
      if (lines.length)
        out.push(`\\begin{gather*}\n  ${lines.join(" \\\\\n  ")}\n\\end{gather*}`);
    } else if (result?.kind === "plot") {
      out.push(plotTex(block, result.curves, result.marks, look));
    }
  }
  return `${out.join("\n\n")}\n`;
}

/** A plot in pgfplots, from the same points that the page shows. */
export function plotTex(
  block: PlotBlock,
  curves: (Curve | null)[],
  marks: number[],
  look: Look,
): string {
  const {
    x,
    y,
    lines,
    marks: points,
    area,
    equal,
  } = picture(block, curves, marks, {
    width: 720,
    height: 300,
  });
  const asX = (at: number) =>
    x.from + ((at - area.left) / (area.right - area.left)) * (x.to - x.from);
  const asY = (at: number) =>
    y.from + ((area.bottom - at) / (area.bottom - area.top)) * (y.to - y.from);
  const number = (value: number) => String(Number(value.toPrecision(5)));
  const { colors } = look;
  const colorOf = (curve: number) => `curve${(curve % colors.length) + 1}`;
  const used = [...new Set([0, ...lines.map(({ curve }) => curve % colors.length)])];
  const several = lines.length > 1;
  // Under the axis, where it covers no curve.
  const legend = several
    ? `, legend style={at={(0.5,${x.label ? -0.24 : -0.14})}, anchor=north, draw=none, legend columns=-1, /tikz/every even column/.append style={column sep=1em}}`
    : "";
  const out = [
    "% \\usepackage{pgfplots} \\pgfplotsset{compat=1.18}",
    "\\begin{tikzpicture}",
    ...used.map(
      (curve) =>
        `  \\definecolor{${colorOf(curve)}}{HTML}{${colors[curve].slice(1).toUpperCase()}}`,
    ),
    `  \\begin{axis}[width=\\linewidth, height=0.5\\linewidth, xmin=${number(x.from)}, xmax=${number(x.to)}, ymin=${number(y.from)}, ymax=${number(y.to)}${x.label ? `, xlabel={${labelTex(x.label)}}` : ""}${y.label ? `, ylabel={${labelTex(y.label)}}` : ""}, grid=major, no marks${equal ? ", axis equal image" : ""}${legend}]`,
  ];
  for (const { curve, dashed, pieces } of lines)
    for (const [n, piece] of pieces.entries()) {
      // Every third point is plenty on paper.
      const kept = piece.filter((_, i) => i % 3 === 0 || i === piece.length - 1);
      const style = `thick, ${colorOf(curve)}${dashed ? ", dashed" : ""}${several && n > 0 ? ", forget plot" : ""}`;
      out.push(
        `    \\addplot[${style}] coordinates {${kept.map((at) => `(${number(asX(at.x))},${number(asY(at.y))})`).join(" ")}};`,
      );
      if (several && n === 0)
        out.push(`    \\addlegendentry{$${block.curves[curve].trim()}$}`);
    }
  for (const { at, label, left } of points)
    out.push(
      `    \\addplot[only marks, mark=*, ${colorOf(0)}${several ? ", forget plot" : ""}] coordinates {(${number(asX(at.x))},${number(asY(at.y))})} node[black, above ${left ? "left" : "right"}] {${labelTex(label)}};`,
    );
  out.push("  \\end{axis}", "\\end{tikzpicture}");
  return out.join("\n");
}

/** What a curve is called in a list of them, when it is short. */
export const curveName = (tree: Tree): string | null => {
  const text = plainOf(tree);
  return text && text.length <= 24 ? text : null;
};

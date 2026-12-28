// A sheet as LaTeX for a paper: text, formulas with their answers, and plots with pgfplots.

import { pictureTex, textTex, type Look } from "@scholarkit/plots";
import type { PlotBlock, Sheet } from "./model.js";
import { namesIn, picture, plainOf, type Shown } from "./plot.js";
import type { Results } from "./run.js";
import { rangeTree } from "./ranges.js";
import type { Answer } from "./task.js";
import type { Tree } from "./tree.js";
import { writeName, writeNumber, writeTex } from "./write.js";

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
      out.push(plotTex(block, result, look));
    }
  }
  return `${out.join("\n\n")}\n`;
}

/** A plot in pgfplots, from the same points that the page shows. */
export function plotTex(block: PlotBlock, shown: Shown, look: Look): string {
  const own = picture(block, shown, { width: 720, height: 300 });
  return pictureTex(own, look, namesIn(own, block, shown));
}

/** What a curve is called in a list of them, when it is short. */
export const curveName = (tree: Tree): string | null => {
  const text = plainOf(tree);
  return text && text.length <= 24 ? text : null;
};

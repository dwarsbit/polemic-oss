// A whole sheet as one picture, for a page in Cursive or Binder: its text, its formulas with their
// answers and its plots. Formulas come in as outlines, so the picture needs no fonts for them.

import {
  escaped,
  placed,
  svgMarks,
  svgStart,
  wideOf,
  withLegend,
  type Look,
  type Outline,
  type Setter,
} from "@scholarkit/plots";
import { keptOf } from "./kept.js";
import { answerTex } from "./latex.js";
import type { Sheet } from "./model.js";
import { namesIn, picture } from "./plot.js";
import type { Results } from "./run.js";

const WIDTH = 720;
const EDGE = 16;
const TEXT = 16;
const MATH = 18;
const LINE = 24;
const GAP = 14;
const PLOT = { width: WIDTH - 2 * EDGE, height: 280 };

const round = (value: number) => Math.round(value * 100) / 100;

export function toPageSvg(
  sheet: Sheet,
  results: Results,
  look: Look,
  set: Setter,
): string {
  const out: string[] = [];
  let y = EDGE;

  const text = (words: string, x: number, at: number, color: string, size = TEXT) =>
    out.push(
      `<text x="${round(x)}" y="${round(at)}" font-size="${size}" fill="${color}">${escaped(words)}</text>`,
    );
  const place = (
    { path }: Outline,
    x: number,
    at: number,
    size: number,
    color: string,
  ) =>
    out.push(
      `<path fill="${color}" d="${placed(path, size, { x, y: at })
        .map(([step, places]) => step + places.join(" "))
        .join("")}"/>`,
    );
  /** A formula on a line of its own, smaller when it is too wide. */
  const formula = (tex: string, color: string, x = EDGE) => {
    const own = set(tex);
    if (!own) {
      text(tex, x, y + TEXT, color);
      y += LINE;
      return;
    }
    const size = Math.min(MATH, (WIDTH - EDGE - x) / own.width);
    place(own, x, y + own.up * size, size, color);
    y += (own.up + own.down) * size;
  };
  /** Text with formulas between dollar signs, over as many lines as it needs. */
  const paragraph = (words: string) => {
    let x = EDGE;
    y += TEXT;
    for (const [, tex, word, space] of words.matchAll(
      /\$([^$\n]+)\$|([^\s$]+|\$)|(\s+)/g,
    )) {
      if (space) {
        x += 0.25 * TEXT;
        continue;
      }
      const own = tex ? set(tex) : null;
      const wide = (own ? own.width : wideOf(tex ?? word)) * TEXT;
      if (x > EDGE && x + wide > WIDTH - EDGE) {
        x = EDGE;
        y += LINE;
      }
      if (own) place(own, x, y, TEXT, look.ink);
      else text(tex ?? word, x, y, look.ink);
      x += wide;
    }
    y += LINE - TEXT;
  };

  for (const block of sheet.blocks) {
    const before = y;
    const result = results.get(block.id);
    if (block.kind === "text")
      for (const line of block.text.trim().split("\n")) {
        if (line.trim()) paragraph(line.trim());
      }
    else if (block.kind === "math") {
      if (block.tex.trim()) formula(block.tex, look.ink);
      const answer =
        result?.kind === "math" && result.answer ? answerTex(result.answer) : null;
      if (answer) {
        y += 8;
        const near = answer.approx ? `\\quad\\approx ${answer.approx}` : "";
        const sign =
          result?.kind === "math" && result.answer?.kind === "value" ? "=" : "";
        formula(`${sign}${answer.exact}${near}`, look.colors[0], EDGE + 20);
      }
    } else if (block.kind === "check")
      for (const line of block.lines) {
        if (!line.trim()) continue;
        formula(line, look.ink);
        y += 9;
      }
    else if (result?.kind === "plot") {
      const bare = picture(block, result, PLOT);
      const own = withLegend(bare, namesIn(bare, block, result), set);
      out.push(
        `<g transform="translate(${EDGE} ${round(y)})">${svgMarks(own, look, `area-${block.id}`)}</g>`,
      );
      y += own.height;
    }
    if (y > before) y += GAP;
  }
  const height = Math.ceil(y - (out.length ? GAP : 0) + EDGE);
  return `${svgStart(WIDTH, height, keptOf(sheet))}\n${out.join("\n")}\n</svg>`;
}

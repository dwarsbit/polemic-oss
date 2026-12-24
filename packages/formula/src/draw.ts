// A plot as a picture of its own, SVG or PDF. The PDF has the fonts every reader has, Times and
// Symbol, so it stays small and sharp in a paper.

import { strFromU8, strToU8, unzlibSync, zlibSync } from "fflate";
import type { Sheet } from "./model";
import { readSheet } from "./open";
import { legendLine, type Outline, type Picture, type Point } from "./plot";
import { charOf } from "./times";

export interface Look {
  ink: string;
  quiet: string;
  grid: string;
  /** For each curve; a plot with more starts again. */
  colors: string[];
}

/** For paper. The first color is the app's own. */
export const lookOf = (tint: string): Look => ({
  ink: "#1c1917",
  quiet: "#6b6670",
  grid: "#e4e2e6",
  colors: [tint, "#B64466", "#2C7899", "#B5841C", "#6C5BB3", "#4E6B2A"],
});

type Mark =
  | {
      is: "line";
      points: Point[];
      color: string;
      width: number;
      dash?: number[];
      clipped?: boolean;
    }
  | { is: "dot"; at: Point; color: string }
  | { is: "outline"; at: Point; size: number; path: Outline["path"]; color: string }
  | {
      is: "text";
      at: Point;
      text: string;
      color: string;
      anchor: "start" | "middle" | "end";
      bold?: boolean;
    };

const SIZE = 12;

function* marksOf(picture: Picture, look: Look): Generator<Mark> {
  const { area, x, y, zero, lines, marks, toX, toY, legend = [] } = picture;
  const styleOf = (curve: number, dashed: boolean) => ({
    color: look.colors[curve % look.colors.length],
    width: dashed ? 1.5 : 2.25,
    ...(dashed ? { dash: [5, 4] } : {}),
  });
  for (const { at } of y.ticks)
    yield {
      is: "line",
      points: [
        { x: area.left, y: toY(at) },
        { x: area.right, y: toY(at) },
      ],
      color: look.grid,
      width: 1,
    };
  if (zero.y !== null)
    yield {
      is: "line",
      points: [
        { x: area.left, y: zero.y },
        { x: area.right, y: zero.y },
      ],
      color: look.quiet,
      width: 1,
    };
  if (zero.x !== null)
    yield {
      is: "line",
      points: [
        { x: zero.x, y: area.top },
        { x: zero.x, y: area.bottom },
      ],
      color: look.quiet,
      width: 1,
    };
  for (const { at, label } of y.ticks)
    yield {
      is: "text",
      at: { x: area.left - 8, y: toY(at) + 4 },
      text: label,
      color: look.quiet,
      anchor: "end",
    };
  for (const { at, label } of x.ticks)
    yield {
      is: "text",
      at: { x: toX(at), y: area.bottom + 18 },
      text: label,
      color: look.quiet,
      anchor: "middle",
    };
  if (x.label)
    yield {
      is: "text",
      at: { x: area.right, y: area.bottom + 36 },
      text: x.label,
      color: look.quiet,
      anchor: "end",
    };
  if (y.label)
    yield {
      is: "text",
      at: { x: 4, y: 14 },
      text: y.label,
      color: look.quiet,
      anchor: "start",
    };
  for (const { curve, dashed, pieces } of lines)
    for (const points of pieces)
      yield {
        is: "line",
        points,
        ...styleOf(curve, dashed),
        clipped: true,
      };
  for (const { at, label, left } of marks) {
    yield { is: "dot", at, color: look.colors[0] };
    yield {
      is: "text",
      at: { x: at.x + (left ? -10 : 10), y: at.y - 8 },
      text: label,
      color: look.ink,
      anchor: left ? "end" : "start",
      bold: true,
    };
  }
  for (const one of legend) {
    const { at, size, name } = one;
    yield { is: "line", points: legendLine(one), ...styleOf(one.curve, one.dashed) };
    yield typeof name === "string"
      ? { is: "text", at, text: name, color: look.ink, anchor: "start" }
      : { is: "outline", at, size, path: name.path, color: look.ink };
  }
}

/** An outline's steps at their size and place, x and y in turn. */
export const placed = (
  path: Outline["path"],
  size: number,
  { x, y }: Point,
): Array<[string, number[]]> =>
  path.map(([step, ...rest]) => [
    step,
    rest.map((one, n) => round(one * size + (n % 2 ? y : x))),
  ]);

const round = (value: number) => Math.round(value * 100) / 100;
export const escaped = (text: string) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const pathOf = (points: Point[]) =>
  points.map(({ x, y }, n) => `${n ? "L" : "M"}${round(x)} ${round(y)}`).join("");

/** The start of a picture as SVG, with the sheet it can be opened from. */
export const svgStart = (width: number, height: number, sheet?: Sheet): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="'Times New Roman', Times, serif" font-size="${SIZE}">${sheet ? `\n<metadata>${keptOf(sheet)}</metadata>` : ""}`;

export const toSvg = (picture: Picture, look: Look, sheet?: Sheet): string =>
  `${svgStart(picture.width, picture.height, sheet)}\n${svgMarks(picture, look)}\n</svg>`;

/** A plot's own part of an SVG. Plots in one picture each need an id for their edge. */
export function svgMarks(picture: Picture, look: Look, id = "area"): string {
  const { area } = picture;
  const out = [
    `<clipPath id="${id}"><rect x="${round(area.left)}" y="${round(area.top)}" width="${round(area.right - area.left)}" height="${round(area.bottom - area.top)}"/></clipPath>`,
  ];
  for (const mark of marksOf(picture, look))
    if (mark.is === "line")
      out.push(
        `<path d="${pathOf(mark.points)}" fill="none" stroke="${mark.color}" stroke-width="${mark.width}" stroke-linejoin="round"${mark.dash ? ` stroke-dasharray="${mark.dash.join(" ")}"` : ""}${mark.clipped ? ` clip-path="url(#${id})"` : ""}/>`,
      );
    else if (mark.is === "dot")
      out.push(
        `<circle cx="${round(mark.at.x)}" cy="${round(mark.at.y)}" r="4" fill="${mark.color}" stroke="#fff" stroke-width="1.5"/>`,
      );
    else if (mark.is === "outline")
      out.push(
        `<path fill="${mark.color}" d="${placed(mark.path, mark.size, mark.at)
          .map(([step, at]) => step + at.join(" "))
          .join("")}"/>`,
      );
    else
      out.push(
        `<text x="${round(mark.at.x)}" y="${round(mark.at.y)}" fill="${mark.color}" text-anchor="${mark.anchor}"${mark.bold ? ' font-weight="bold"' : ""}>${escaped(mark.text)}</text>`,
      );
  return out.join("\n");
}

/** What stands before a sheet that a picture holds, so that it can be opened again. */
const KEPT = "formula-sheet:";

/** A sheet as one line of plain text, to go along in a file. `sheetIn` reads it. */
export const keptOf = (sheet: Sheet): string => `${KEPT}${packed(sheet)}`;

function packed(sheet: Sheet): string {
  let text = "";
  for (const byte of zlibSync(strToU8(JSON.stringify(sheet)), { level: 9 }))
    text += String.fromCharCode(byte);
  return btoa(text);
}

/** The sheet in a file we made, or null: a picture, a PDF or LaTeX code. */
export function sheetIn(file: string | Uint8Array): Sheet | null {
  const text = typeof file === "string" ? file : strFromU8(file, true);
  const found = /formula-sheet:([A-Za-z0-9+/=]+)/.exec(text);
  if (!found) return null;
  try {
    const bytes = Uint8Array.from(atob(found[1]), (c) => c.charCodeAt(0));
    const json = strFromU8(unzlibSync(bytes, { out: new Uint8Array(1_000_000) }));
    return readSheet(JSON.parse(json));
  } catch {
    return null;
  }
}

/** Pixels to points. */
const POINT = 0.75;

export function toPdf(picture: Picture, look: Look, sheet?: Sheet): Uint8Array {
  const { width, height, area } = picture;
  // PDF counts from the bottom left, up. This turns the page to count as we do.
  const out = [`${POINT} 0 0 ${-POINT} 0 ${round(height * POINT)} cm 1 j`];
  for (const mark of marksOf(picture, look)) {
    if (mark.is === "line") {
      const line = mark.points
        .map(({ x, y }, n) => `${round(x)} ${round(y)} ${n ? "l" : "m"}`)
        .join(" ");
      out.push(
        `q${mark.clipped ? ` ${round(area.left)} ${round(area.top)} ${round(area.right - area.left)} ${round(area.bottom - area.top)} re W n` : ""} ${colorOf(mark.color)} RG ${mark.width} w [${(mark.dash ?? []).join(" ")}] 0 d ${line} S Q`,
      );
    } else if (mark.is === "dot") {
      const p = (x: number, y: number) =>
        `${round(mark.at.x + x * 4)} ${round(mark.at.y + y * 4)}`;
      const k = 0.5523;
      out.push(
        `1 1 1 RG ${colorOf(mark.color)} rg 1.5 w ${p(1, 0)} m ${p(1, k)} ${p(k, 1)} ${p(0, 1)} c ${p(-k, 1)} ${p(-1, k)} ${p(-1, 0)} c ${p(-1, -k)} ${p(-k, -1)} ${p(0, -1)} c ${p(k, -1)} ${p(1, -k)} ${p(1, 0)} c h B`,
      );
    } else if (mark.is === "outline") {
      const steps = placed(mark.path, mark.size, mark.at).map(([step, at]) =>
        step === "Z" ? "h" : `${at.join(" ")} ${step.toLowerCase()}`,
      );
      out.push(`${colorOf(mark.color)} rg ${steps.join(" ")} f`);
    } else {
      const chars = [...mark.text].map(charOf);
      const wide = chars.reduce((sum, one) => sum + one.width, 0) * SIZE;
      let x =
        mark.at.x -
        (mark.anchor === "end" ? wide : mark.anchor === "middle" ? wide / 2 : 0);
      for (const { code, symbol, width: own } of chars) {
        out.push(
          `BT ${colorOf(mark.color)} rg /${symbol ? "S" : mark.bold ? "B" : "T"} ${SIZE} Tf 1 0 0 -1 ${round(x)} ${round(mark.at.y)} Tm <${code.toString(16).padStart(2, "0")}> Tj ET`,
        );
        x += own * SIZE;
      }
    }
  }
  const content = zlibSync(strToU8(out.join("\n")));
  const font = (name: string, encoding = " /Encoding /WinAnsiEncoding") =>
    `<< /Type /Font /Subtype /Type1 /BaseFont /${name}${encoding} >>`;
  return fileOf(
    [
      "<< /Type /Catalog /Pages 2 0 R >>",
      "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${round(width * POINT)} ${round(height * POINT)}] /Contents 4 0 R /Resources << /Font << /T 5 0 R /B 6 0 R /S 7 0 R >> >> >>`,
      [`<< /Length ${content.length} /Filter /FlateDecode >>`, content],
      font("Times-Roman"),
      font("Times-Bold"),
      font("Symbol", ""),
      ...(sheet ? [`<< /Keywords (${keptOf(sheet)}) >>`] : []),
    ],
    sheet ? 8 : null,
  );
}

const colorOf = (hex: string) =>
  [1, 3, 5].map((at) => round(parseInt(hex.slice(at, at + 2), 16) / 255)).join(" ");

function fileOf(
  objects: Array<string | [string, Uint8Array]>,
  info: number | null,
): Uint8Array {
  const chunks: Uint8Array[] = [];
  let size = 0;
  const write = (part: string | Uint8Array) => {
    const bytes = typeof part === "string" ? strToU8(part, true) : part;
    chunks.push(bytes);
    size += bytes.length;
  };
  write("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n");
  const places = objects.map((object, n) => {
    const place = size;
    write(`${n + 1} 0 obj\n`);
    if (typeof object === "string") write(object);
    else {
      write(`${object[0]}\nstream\n`);
      write(object[1]);
      write("\nendstream");
    }
    write("\nendobj\n");
    return place;
  });
  const table = size;
  write(
    `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${places.map((place) => `${String(place).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R${info ? ` /Info ${info} 0 R` : ""} >>\nstartxref\n${table}\n%%EOF\n`,
  );
  const file = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    file.set(chunk, offset);
    offset += chunk.length;
  }
  return file;
}

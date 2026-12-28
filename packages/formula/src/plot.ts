// Turns curves into a picture: where the lines run on the axes that show them.

import {
  frameOf,
  levelLines,
  markAt,
  near,
  shadeOf,
  short,
  simplified,
  traced,
  type Frame,
  type Named,
  type Picture,
  type PlotArea,
  type PlotDot,
  type PlotLine,
  type PlotMark,
  type PlotNote,
  type Point,
} from "@scholarkit/plots";
import type { Curve } from "./curve.js";
import { evaluate, rootsBetween } from "./evaluate.js";
import type { Fitted } from "./fitting.js";
import { alongTree } from "./runs.js";
import type { PlotBlock } from "./model.js";
import { pointsOf } from "./table.js";
import {
  isDrawn,
  runsAlong,
  runsOf,
  type Along,
  type Region,
  type Run,
} from "./runs.js";
import { areaOf, areaText, drawnShade, shadesOf } from "./shade.js";
import { sightOf, type Range } from "./sight.js";
import { head, parts, type Tree } from "./tree.js";
import { writeName } from "./write.js";

/** What a plot shows, as the lines above it make it. */
export interface Shown {
  curves: (Curve | null)[];
  /** The solutions of the line it belongs to. */
  marks: number[];
  /** What came out of fitting the measured points. */
  fitted?: Fitted | null;
}

/** The two sides of an equation as they were written. */
export function sidesOf(tex: string): [string, string] | null {
  let depth = 0;
  for (let at = 0; at < tex.length; at++) {
    const sign = tex[at];
    if ("{([".includes(sign)) depth++;
    else if ("})]".includes(sign)) depth--;
    else if (sign === "=" && depth === 0) {
      const sides: [string, string] = [
        tex.slice(0, at).trim(),
        tex.slice(at + 1).trim(),
      ];
      return sides.every(Boolean) && !/[<>]|\\[lg]eq?\b|=/.test(sides[1])
        ? sides
        : null;
    }
  }
  return null;
}

export function picture(
  block: PlotBlock,
  { curves, marks, fitted }: Shown,
  size: { width: number; height: number },
): Picture {
  // The points and their curve have the two colors after those of the curves.
  const runs: (Run | null)[] = [
    ...runsOf(block, curves),
    null,
    fitted?.kind === "fit" ? alongTree(fitted.tree, fitted.by) : null,
  ];
  const points = block.table ? pointsOf(block.table) : [];
  // Measured places are plain numbers, also on a wave.
  const waves =
    points.length === 0 && runs.some((run) => run?.way === "up" && run.waves);
  const framed = (x: Range, y: Range, turns: boolean) =>
    frameOf(
      size,
      { from: x[0], to: x[1], label: block.x.label, turns },
      { from: y[0], to: y[1], label: block.y.label },
    );
  const shapeOf = ({ area }: Frame) =>
    (area.right - area.left) / (area.bottom - area.top);
  const shades = shadesOf(block, runs);
  const ends = [
    ...shades.flatMap(({ shade: { from, till } }) => [from, till]),
    ...cornersOf(runs),
  ];
  const look = (shape: number) => sightOf(block, runs, marks, shape, ends, points);
  // How much room the numbers take only shows once they are there.
  let sight = look(shapeOf(framed([-10, 10], [-10, 10], false)));
  let frame = framed(sight.x, sight.y, waves && !sight.equal);
  if (sight.equal) {
    sight = look(shapeOf(frame));
    frame = framed(sight.x, sight.y, false);
  }
  const { x, y, equal } = sight;
  const { toX, toY } = frame;
  const placed = (piece: Point[]) =>
    piece.map((one) => ({ x: toX(one.x), y: toY(one.y) }));

  const plain = runs.filter(runsAlong);
  const areas: PlotArea[] = [];
  const notes: PlotNote[] = [];
  const lines: PlotLine[] = [];
  const dots: PlotDot[] = [];
  runs.forEach((run, color) => {
    if (!run) return;
    if (run.way === "still") {
      dots.push(...inSight([run.at], x, y).map((at) => ({ color, at, open: false })));
      return;
    }
    if (run.way === "region") {
      const cells = [Math.ceil(size.width / 3), Math.ceil(size.height / 3)] as const;
      const rings = shadeOf(run.f, x, y, ...cells);
      areas.push({ color, rings: rings.map((ring) => simplified(placed(ring))) });
      run.edges.forEach((edge) =>
        lines.push({
          color,
          dashed: edge.strict,
          pieces: edgeOf(run, edge, x, y, size).map(placed),
        }),
      );
      return;
    }
    const drawn = follow(run, x, y, size);
    dots.push(...drawn.dots.map((dot) => ({ ...dot, color })));
    lines.push({
      color,
      dashed: runsAlong(run) && run.flat && runs.some((one) => one && !isFlat(one)),
      pieces: drawn.pieces.map(placed),
    });
  });

  for (const shaded of shades) {
    const { rings, notes: own } = drawnShade(shaded, sight, size.width / 2);
    areas.push({
      color: shaded.color,
      rings: rings.map((ring) => simplified(placed(ring))),
    });
    notes.push(...own.map(({ at, text }) => ({ at: placed([at])[0], text })));
  }

  dots.push(
    ...inSight(points, x, y).map((at) => ({ color: curves.length, at, open: false })),
  );

  const up = plain.filter((run) => run.way === "up");
  const first = up.find((run) => !run.flat) ?? up[0];
  const marked = block.point !== null ? [block.point] : marks;
  /** With the unit, for an axis that says it: “t (minutes)” or “t [s]”. */
  const said = (value: number, span: number, label: string) => {
    const unit = /[([]([^()[\]]+)[)\]]\s*$/.exec(label)?.[1];
    return unit ? `${short(value, span)} ${unit}` : short(value, span);
  };
  return {
    ...frame,
    areas,
    lines,
    dots: dots.map((dot) => ({ ...dot, at: placed([dot.at])[0] })),
    marks: marked.flatMap((at): PlotMark[] => {
      const height = first ? first.at(at) : NaN;
      return inSight([{ x: at, y: height }], x, y).map((one) => {
        const place = `${said(at, x[1] - x[0], block.x.label)}, ${said(height, y[1] - y[0], block.y.label)}`;
        const label = /[a-zµ°%]/i.test(place) ? place : `(${place})`;
        return markAt(frame, placed([one])[0], label);
      });
    }),
    notes,
    equal,
  };
}

/** Where the edges of regions meet near 0: what they enclose together is what to see. */
function cornersOf(runs: (Run | null)[]): number[] {
  const edges = runs
    .flatMap((run) => (run?.way === "region" ? run.edges.map((one) => one.run) : []))
    .filter(runsAlong)
    .filter(({ way }) => way === "up")
    .slice(0, 6);
  return edges.flatMap((a, n) =>
    edges
      .slice(n + 1)
      .flatMap((b) => rootsBetween((x) => a.at(x) - b.at(x), -10, 10, 400)),
  );
}

const isFlat = (run: Run) => runsAlong(run) && run.flat;

const inSight = (points: Point[], [x0, x1]: Range, [y0, y1]: Range): Point[] =>
  points.filter(({ x, y }) => x >= x0 && x <= x1 && y >= y0 && y <= y1);

/** The edge of a region, where its other limits hold. */
function edgeOf(
  { edges }: Region,
  own: Region["edges"][number],
  x: Range,
  y: Range,
  size: { width: number; height: number },
): Point[][] {
  const { pieces } = follow(own.run, x, y, size);
  const others = edges.filter((one) => one !== own);
  if (others.length === 0) return pieces;
  const tiny = 1e-9 * Math.max(x[1] - x[0], y[1] - y[0]);
  const holds = (at: Point) => others.every(({ f }) => f(at.x, at.y) >= -tiny);
  /** Where it stops holding between a place where it does and one where it doesn't. */
  const last = (inside: Point, outside: Point): Point => {
    let [a, b] = [inside, outside];
    for (let n = 0; n < 24; n++) {
      const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      if (holds(middle)) a = middle;
      else b = middle;
    }
    return a;
  };
  return pieces.flatMap((piece) => {
    const kept: Point[][] = [[]];
    piece.forEach((at, n) => {
      const before = piece[n - 1];
      const [now, then] = [holds(at), n > 0 && holds(before)];
      if (now && !then && n > 0) kept.at(-1)!.push(last(at, before));
      if (now) kept.at(-1)!.push(at);
      if (then && !now) {
        kept.at(-1)!.push(last(before, at));
        kept.push([]);
      }
    });
    return kept.filter((one) => one.length > 1);
  });
}

/** The line of a curve on the part of the plane that is in sight. */
function follow(
  run: Exclude<Run, { way: "still" | "region" }>,
  x: Range,
  y: Range,
  { width, height }: { width: number; height: number },
): { pieces: Point[][]; dots: Omit<PlotDot, "color">[] } {
  if (run.way === "path") return { pieces: near(run.points, x, y), dots: [] };
  if (run.way === "plane") {
    const lines = levelLines(run.f, x, y, Math.ceil(width / 3), Math.ceil(height / 3));
    // Straight stretches need no point every few pixels.
    const [wide, high] = [(x[1] - x[0]) / width, (y[1] - y[0]) / height];
    const pieces = lines.map((line) =>
      simplified(line.map((one) => ({ x: one.x / wide, y: one.y / high }))).map(
        (one) => ({ x: one.x * wide, y: one.y * high }),
      ),
    );
    return { pieces, dots: [] };
  }
  const isUp = run.way === "up";
  const [along, across] = isUp ? [x, y] : [y, x];
  const turned = ({ x: a, y: b }: Point): Point =>
    isUp ? { x: a, y: b } : { x: b, y: a };
  const breaks = run.breaks(...along);
  // Just beside the place itself, which belongs to one of the two pieces.
  const beside = 1e-9 * (along[1] - along[0]);
  const ends = [along[0] - beside, ...breaks, along[1] + beside];
  const pieces = ends
    .slice(1)
    .flatMap((to, n) => traced(run.at, [ends[n] + beside, to - beside], across));
  return {
    pieces: pieces.map((piece) => piece.map(turned)),
    dots: breaks.flatMap((at) =>
      endsAt(run, at, along[1] - along[0], across[1] - across[0])
        .filter(({ y: b }) => b >= across[0] && b <= across[1])
        .map(({ y: b, open }) => ({ at: turned({ x: at, y: b }), open })),
    ),
  };
}

/** Where the pieces of a function end when they don't meet: open where the end isn't part of it. */
function endsAt(
  { at }: Along,
  place: number,
  long: number,
  high: number,
): Array<{ y: number; open: boolean }> {
  const step = 1e-7 * long;
  const own = at(place);
  const same = (a: number, b: number) => Math.abs(a - b) < 1e-4 * high;
  const sides = [at(place - step), at(place + step)].filter(Number.isFinite);
  if (sides.length === 2 && same(sides[0], sides[1])) {
    if (same(own, sides[0])) return [];
    sides.pop();
  }
  const ends = sides.map((y) => ({ y, open: !same(y, own) }));
  return Number.isFinite(own) && ends.every(({ open }) => open)
    ? [...ends, { y: own, open: false }]
    : ends;
}

/** What each thing in a picture is called, for a legend. */
export const namesIn = (
  { areas, lines, dots }: Picture,
  block: PlotBlock,
  { curves, fitted }: Shown,
): Named[] => [
  ...curves.flatMap((curve, color): Named[] => {
    if (!isDrawn(curve)) return [];
    const isIt = (one: { color: number }) => one.color === color;
    const line = lines.find((one) => isIt(one) && one.pieces.length > 0);
    if (!line && ![...areas, ...dots, ...lines].some(isIt)) return [];
    return [
      {
        color,
        sign: line?.dashed ? "dashed" : dots.some(isIt) && !line ? "dot" : "line",
        tex: block.curves[color].trim(),
        plain: curve.kind === "curve" ? plainOf(curve.tree) : null,
      },
    ];
  }),
  ...(block.table && dots.some(({ color }) => color === curves.length)
    ? [
        {
          color: curves.length,
          sign: "dot" as const,
          tex: writeName(block.table.y),
          plain: block.table.y,
        },
      ]
    : []),
  ...(fitted?.kind === "fit"
    ? [
        {
          color: curves.length + 1,
          sign: "line" as const,
          tex: fitted.tex,
          plain: plainOf(fitted.tree),
        },
      ]
    : []),
];

/** How large the shade of each curve is, for the page's own list. */
export const areasIn = (
  block: PlotBlock,
  curves: (Curve | null)[],
): Map<number, string> =>
  new Map(
    shadesOf(block, runsOf(block, curves)).flatMap((one): Array<[number, string]> => {
      const area = areaOf(one);
      return area === null ? [] : [[one.color, areaText(area)]];
    }),
  );

/** The number a constant stands at, for the page's list of curves. */
export const heightOf = (curve: Curve | null): number | null =>
  curve?.kind === "curve" && curve.by === null && curve.free.length === 0
    ? evaluate(curve.tree)
    : null;

/** A short formula as plain text, to name a curve in a picture; null for one that needs LaTeX. */
export function plainOf(tree: Tree): string | null {
  if (typeof tree === "number") return String(tree).replace("-", "−");
  if (typeof tree === "string")
    return tree.length === 1 ? tree : tree === "Pi" ? "π" : null;
  const all = parts(tree).map(plainOf);
  if (all.some((one) => one === null)) return null;
  const [a, b] = all as string[];
  switch (head(tree)) {
    case "Add":
      return all.join(" + ").replaceAll("+ −", "− ");
    case "Negate":
      return /[+−]/.test(a) ? null : `−${a}`;
    case "Power":
      return /^\w$/.test(a) && (b === "2" || b === "3")
        ? `${a}${b === "2" ? "²" : "³"}`
        : null;
    case "Multiply":
      return all.every((one) => /^[\wπ²³]+$/.test(one!)) ? all.join("") : null;
    case "Sin":
    case "Cos":
    case "Tan":
    case "Ln":
      return /^\w$/.test(a)
        ? `${head(tree)!.toLowerCase()} ${a}`
        : `${head(tree)!.toLowerCase()}(${a})`;
    default:
      return null;
  }
}

/** Whether a plot has anything to look at yet. */
export const isShown = (block: PlotBlock, { curves }: Shown): boolean =>
  curves.some(isDrawn) || (block.table !== null && pointsOf(block.table).length > 0);

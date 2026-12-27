/**
 * Which symbol a drawing is. It runs Hand-TeX's network (see the README) on the device
 * itself: five layers that each look at 3 by 3 squares and halve the picture, then one
 * score per shape. It needs no library, and a drawing takes some tens of milliseconds.
 */

export type Point = [x: number, y: number];
export type Stroke = Point[];

/** `data/model.json`: the weights in 8 bits, with a scale for each row of them. */
interface ModelFile {
  layers: { out: number; in: number }[];
  /** The shape each class of the network belongs to. */
  shapes: number[];
  data: string;
}

interface Layer {
  out: number;
  in: number;
  bias: Float32Array;
  weights: Float32Array;
}

export interface Model {
  layers: Layer[];
  scores: { bias: Float32Array; weights: Float32Array };
  shapes: number[];
  /** How many shapes there are. */
  count: number;
}

export function readModel(file: ModelFile): Model {
  const bytes = Uint8Array.from(atob(file.data), (char) => char.charCodeAt(0));
  let at = 0;
  const floats = (count: number) => {
    const values = new Float32Array(bytes.buffer.slice(at, at + 4 * count));
    at += 4 * count;
    return values;
  };
  const rows = (count: number, each: number) => {
    const scales = floats(count);
    const bias = floats(count);
    const small = new Int8Array(bytes.buffer, at, count * each);
    at += small.length;
    const weights = Float32Array.from(
      small,
      (value, i) => value * scales[Math.floor(i / each)]!,
    );
    return { bias, weights };
  };
  const layers = file.layers.map((layer) => ({
    ...layer,
    ...rows(layer.out, layer.in * 9),
  }));
  const scores = rows(file.shapes.length, layers.at(-1)!.out);
  return { layers, scores, shapes: file.shapes, count: Math.max(...file.shapes) + 1 };
}

/** The side of the picture the network looks at. */
const SIDE = 64;

/** Puts one layer over a picture of `side` by `side` and halves it. */
function convolve(layer: Layer, input: Float32Array, side: number): Float32Array {
  const padded = side + 2;
  const framed = new Float32Array(layer.in * padded * padded);
  for (let c = 0; c < layer.in; c++) {
    for (let y = 0; y < side; y++) {
      const from = (c * side + y) * side;
      framed.set(
        input.subarray(from, from + side),
        c * padded * padded + (y + 1) * padded + 1,
      );
    }
  }
  const half = side / 2;
  const output = new Float32Array(layer.out * half * half);
  const sums = new Float32Array(side * side);
  const { weights } = layer;
  for (let k = 0; k < layer.out; k++) {
    sums.fill(layer.bias[k]!);
    for (let c = 0; c < layer.in; c++) {
      const w = (k * layer.in + c) * 9;
      // Written out rather than looped over: this is where the time goes.
      const w0 = weights[w]!;
      const w1 = weights[w + 1]!;
      const w2 = weights[w + 2]!;
      const w3 = weights[w + 3]!;
      const w4 = weights[w + 4]!;
      const w5 = weights[w + 5]!;
      const w6 = weights[w + 6]!;
      const w7 = weights[w + 7]!;
      const w8 = weights[w + 8]!;
      for (let y = 0; y < side; y++) {
        let a = (c * padded + y) * padded;
        let to = y * side;
        for (let x = 0; x < side; x++, a++, to++) {
          const b = a + padded;
          const d = b + padded;
          sums[to]! +=
            w0 * framed[a]! +
            w1 * framed[a + 1]! +
            w2 * framed[a + 2]! +
            w3 * framed[b]! +
            w4 * framed[b + 1]! +
            w5 * framed[b + 2]! +
            w6 * framed[d]! +
            w7 * framed[d + 1]! +
            w8 * framed[d + 2]!;
        }
      }
    }
    for (let y = 0; y < half; y++) {
      for (let x = 0; x < half; x++) {
        const at = 2 * (y * side + x);
        output[(k * half + y) * half + x] = Math.max(
          0,
          sums[at]!,
          sums[at + 1]!,
          sums[at + side]!,
          sums[at + side + 1]!,
        );
      }
    }
  }
  return output;
}

/** How likely each shape is, for a picture from `picture`; together they are 1. */
export function likelihoods(model: Model, drawn: Float32Array): Float32Array {
  let side = SIDE;
  let maps = drawn;
  for (const layer of model.layers) {
    maps = convolve(layer, maps, side);
    side /= 2;
  }
  const { bias, weights } = model.scores;
  const width = model.layers.at(-1)!.out;
  const area = side * side;
  const means = Array.from({ length: width }, (_, k) => {
    let sum = 0;
    for (let i = 0; i < area; i++) sum += maps[k * area + i]!;
    return sum / area;
  });
  const scores = model.shapes.map((_, k) =>
    means.reduce((sum, mean, i) => sum + weights[k * width + i]! * mean, bias[k]!),
  );
  const top = Math.max(...scores);
  const shares = scores.map((score) => Math.exp(score - top));
  const total = shares.reduce((sum, share) => sum + share, 0);
  const shapes = new Float32Array(model.count);
  shares.forEach((share, k) => (shapes[model.shapes[k]!]! += share / total));
  return shapes;
}

/** The numbers below are Hand-TeX's own: the network learned from pictures made with them. */
const CANVAS = 1000;

/** How much a small drawing is enlarged: a dot shouldn't become a disc. */
const enlarged = (scale: number) =>
  scale < 4
    ? scale
    : scale < 8
      ? 5 - Math.exp(4 - scale)
      : 2.0614754 + 3 * (1 - 1 / (1 + Math.exp(-0.3 * (scale - 20))));

/** Moves and scales a drawing to the middle of the canvas. */
function centered(strokes: Stroke[], width: number, height: number): Stroke[] {
  const unit = CANVAS / Math.max(width, height);
  const points = strokes.flat();
  if (points.length === 1) return [[[CANVAS / 2, CANVAS / 2]]];
  const xs = points.map(([x]) => x * unit);
  const ys = points.map(([, y]) => y * unit);
  const [left, right] = [Math.min(...xs), Math.max(...xs)];
  const [top, bottom] = [Math.min(...ys), Math.max(...ys)];
  const scale = enlarged(CANVAS / Math.max(right - left, bottom - top, 1e-6));
  const dx = Math.round((CANVAS - (right - left) * scale) / 2 - left * scale);
  const dy = Math.round((CANVAS - (bottom - top) * scale) / 2 - top * scale);
  return strokes.map((stroke) =>
    stroke.map(([x, y]): Point => [
      Math.trunc(x * unit * scale + dx),
      Math.trunc(y * unit * scale + dy),
    ]),
  );
}

/** A drawing made on a sheet of `width` by `height`, as the picture the network looks at. */
export function picture(
  strokes: Stroke[],
  width: number,
  height: number,
): Float32Array {
  const image = new Float32Array(SIDE * SIDE).fill(1);
  const dot = (x: number, y: number) => {
    if (x >= 0 && y >= 0 && x < SIDE && y < SIDE) image[y * SIDE + x] = -1;
  };
  const small = (value: number) => Math.round(value * 0.0576 + 3.2);
  for (const stroke of centered(strokes, width, height)) {
    const points = stroke
      .map(([x, y]): Point => [small(x), small(y)])
      .filter(([x, y], i, all) => x !== all[i - 1]?.[0] || y !== all[i - 1]?.[1]);
    if (points.length === 1) points.push([points[0]![0] + 1, points[0]![1] + 1]);
    points.slice(1).forEach((to, i) => line(points[i]!, to, dot));
  }
  return image;
}

/** Bresenham's line of single dots. */
function line([x0, y0]: Point, [x1, y1]: Point, dot: (x: number, y: number) => void) {
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const stepX = x0 < x1 ? 1 : -1;
  const stepY = y0 < y1 ? 1 : -1;
  let [x, y, error] = [x0, y0, dx + dy];
  for (;;) {
    dot(x, y);
    if (x === x1 && y === y1) return;
    const twice = 2 * error;
    if (twice >= dy) {
      error += dy;
      x += stepX;
    }
    if (twice <= dx) {
      error += dx;
      y += stepY;
    }
  }
}

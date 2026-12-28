// The same exercise with other numbers, so that each student gets their own. Only ones that work
// out as nicely as the first: as many answers, and no roots or fractions where it had none.

import { workOut, type Exercise } from "./mark.js";

/**
 * Whole numbers that can change: no powers, no indices and nothing with a decimal point. The
 * upper bound of an integral is written as a power, and can.
 */
const NUMBERS =
  /(?:(?<![\d.^_]|[\^_]\{)|(?<=\\int\s*_(?:\S|\{[^{}]*\})\s*\^\{?))\d+(?![\d.]*\.\d)(?![\d.])/g;

/** How far an answer is from whole numbers: fractions, then roots, then decimals. */
const roughness = (tex: string): number =>
  /\d\.\d/.test(tex) ? 3 : /\\sqrt/.test(tex) ? 2 : /\\frac/.test(tex) ? 1 : 0;

const answersIn = (tex: string): number => tex.split("\\lor").length;

/** Numbers from 0 up to 1 that are the same every time for one seed. */
export function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** Up to `count` other formulas to start from, found within about `time` milliseconds. */
export function variants(
  exercise: Exercise,
  count: number,
  seed = 1,
  time = 3500,
): string[] {
  const { from } = exercise;
  const first = workOut(exercise);
  if (first.is !== "solved") return [];
  const found = [...from.matchAll(NUMBERS)].map((one) => ({
    at: one.index,
    text: one[0],
  }));
  const larger = found.filter(({ text }) => Number(text) > 1);
  const places = larger.length ? larger : found.filter(({ text }) => text === "1");
  if (places.length === 0) return [];

  const random = seeded(seed);
  const end = Date.now() + time;
  const forms = new Set([from]);
  const answers = new Set([first.answer]);
  const good: string[] = [];
  for (let tries = 0; good.length < count && tries < 2000; tries++) {
    if (Date.now() > end) break;
    let own = "";
    let at = 0;
    for (const { at: place, text } of places) {
      const most = Math.max(9, Math.ceil(Number(text) * 1.6));
      own += from.slice(at, place) + String(2 + Math.floor(random() * (most - 1)));
      at = place + text.length;
    }
    own += from.slice(at);
    if (forms.has(own)) continue;
    forms.add(own);
    const out = workOut({ ...exercise, from: own });
    if (
      out.is !== "solved" ||
      answers.has(out.answer) ||
      answersIn(out.answer) !== answersIn(first.answer) ||
      roughness(out.answer) > roughness(first.answer) ||
      out.answer.length > first.answer.length * 1.4 + 4
    )
      continue;
    answers.add(out.answer);
    good.push(own);
  }
  return good;
}

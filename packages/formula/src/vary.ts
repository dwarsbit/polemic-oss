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

/** Tries before the numbers that work out nicely count as all found. */
const MOST_TRIES = 2000;

/** The other formulas found so far. Give it back to go on where it stopped. */
export interface Versions {
  found: Array<{ from: string; answer: string }>;
  tries: number;
  /** It has as many as were asked for, or there are no more to find. */
  done: boolean;
}

/** One that can't be read or worked out has no answer: another one may. */
function answerTo(exercise: Exercise): string | null {
  try {
    const out = workOut(exercise);
    return out.is === "solved" ? out.answer : null;
  } catch {
    return null;
  }
}

/**
 * Looks for up to `count` other formulas to start from, and stops after about `time`
 * milliseconds. A slow or busy computer needs more rounds for the same ones.
 */
export function variants(
  exercise: Exercise,
  count: number,
  seed = 1,
  time = 3500,
  before: Versions = { found: [], tries: 0, done: false },
): Versions {
  const { from } = exercise;
  const none: Versions = { found: [], tries: 0, done: true };
  const first = answerTo(exercise);
  if (first === null) return none;
  const numbers = [...from.matchAll(NUMBERS)].map((one) => ({
    at: one.index,
    text: one[0],
  }));
  const larger = numbers.filter(({ text }) => Number(text) > 1);
  const places = larger.length ? larger : numbers.filter(({ text }) => text === "1");
  if (places.length === 0) return none;

  const random = seeded(seed);
  const forms = new Set([from]);
  /** The next one to try, or null when it was tried already. */
  const next = (): string | null => {
    let own = "";
    let at = 0;
    for (const { at: place, text } of places) {
      const most = Math.max(9, Math.ceil(Number(text) * 1.6));
      own += from.slice(at, place) + String(2 + Math.floor(random() * (most - 1)));
      at = place + text.length;
    }
    own += from.slice(at);
    if (forms.has(own)) return null;
    forms.add(own);
    return own;
  };
  let tries = 0;
  while (tries < before.tries) {
    next();
    tries++;
  }

  const end = Date.now() + time;
  const found = [...before.found];
  const answers = new Set([first, ...found.map(({ answer }) => answer)]);
  const isDone = () => found.length >= count || tries >= MOST_TRIES;
  // At least one a round, so that every round gets further.
  while (!isDone()) {
    tries++;
    const own = next();
    const answer = own === null ? null : answerTo({ ...exercise, from: own });
    if (
      own !== null &&
      answer !== null &&
      !answers.has(answer) &&
      answersIn(answer) === answersIn(first) &&
      roughness(answer) <= roughness(first) &&
      answer.length <= first.length * 1.4 + 4
    ) {
      answers.add(answer);
      found.push({ from: own, answer });
    }
    if (Date.now() > end) break;
  }
  return { found, tries, done: isDone() };
}

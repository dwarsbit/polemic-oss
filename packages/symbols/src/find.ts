import type { Listing } from "./load";
import { SYMBOLS, type TexSymbol } from "./symbols";

/** Which symbols an app has a use for; every one when left out. */
export type Offers = (symbol: TexSymbol) => boolean;

const fold = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase();

const wordsOf = (text: string) =>
  fold(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

/** The command without what isn't a letter: `\mathbb{R}` is mathbbR. */
const bare = (command: string) => command.replace(/[^A-Za-z]/g, "");

/** How well a symbol fits what was typed, the lowest best, or null when it doesn't. */
function fit(query: string, symbol: TexSymbol, names: string[]): number | null {
  const { command } = symbol;
  if (query.startsWith("\\")) {
    if (command === query) return 0;
    if (command.startsWith(query)) return 1;
    if (command.toLowerCase().startsWith(query.toLowerCase())) return 2;
    const rest = query.slice(1).toLowerCase();
    return rest.length > 1 && command.toLowerCase().includes(rest) ? 3 : null;
  }
  const typed = fold(query);
  const plain = bare(command);
  if (plain === query || command === query) return 0;
  if (names.some((name) => fold(name) === typed)) return 1;
  if (plain.toLowerCase() === typed) return 2;
  if (names.some((name) => fold(name).startsWith(typed))) return 3;
  const tokens = wordsOf(query);
  if (tokens.length === 0) return null;
  const words = [...names, symbol.words ?? ""].flatMap(wordsOf);
  if (tokens.every((token) => words.includes(token))) return 4;
  if (plain.toLowerCase().startsWith(typed)) return 5;
  if (tokens.every((token) => words.some((word) => word.startsWith(token)))) return 6;
  if (typed.length < 3) return null;
  return tokens.every(
    (token) =>
      plain.toLowerCase().includes(token) || words.some((word) => word.includes(token)),
  )
    ? 7
    : null;
}

/** The symbols that fit what was typed, by index, the best first. */
export function search(
  query: string,
  listing: Pick<Listing, "names" | "english">,
  offers: Offers = () => true,
  limit = 60,
): number[] {
  const typed = query.trim();
  if (!typed) return [];
  return SYMBOLS.map((symbol, index) => ({
    index,
    score: offers(symbol)
      ? fit(typed, symbol, [listing.names[index]!, listing.english[index]!])
      : null,
  }))
    .filter((found): found is { index: number; score: number } => found.score !== null)
    .sort((a, b) => a.score - b.score || a.index - b.index)
    .slice(0, limit)
    .map(({ index }) => index);
}

/** What a drawing can be: every symbol that looks like its best shape, and others. */
export interface Matches {
  best: number[];
  others: number[];
}

/** How many other shapes to show, and how likely the later ones have to be. */
const OTHERS = 8;
const SURE = 4;
const LIKELY = 0.002;

/** The symbols of the likeliest shapes, from `likelihoods`. */
export function matches(
  likelihoods: Float32Array,
  offers: Offers = () => true,
): Matches {
  const looks = new Map<number, number[]>();
  SYMBOLS.forEach((symbol, index) => {
    if (symbol.shape === undefined || !offers(symbol)) return;
    looks.set(symbol.shape, [...(looks.get(symbol.shape) ?? []), index]);
  });
  const [best, ...others] = [...looks].sort(
    ([a], [b]) => likelihoods[b]! - likelihoods[a]!,
  );
  return {
    best: best?.[1] ?? [],
    others: others
      .slice(0, OTHERS)
      .filter(([shape], i) => i < SURE || likelihoods[shape]! >= LIKELY)
      .map(([, symbols]) => symbols[0]!),
  };
}

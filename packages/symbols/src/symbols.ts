import data from "./data/symbols.json";

/** A symbol of LaTeX, as `data/names.txt` lists it. */
export interface TexSymbol {
  /** The command. In one with a place to write, such as `\hat{|}`, the bar is the caret. */
  command: string;
  /** The package that has it, or nothing when LaTeX itself does. */
  package?: string;
  /** Works in text, not in math. */
  text?: true;
  /** KaTeX can show it, so Cursive can. */
  katex?: true;
  /** What the recognizer knows it by; symbols that look the same share one. */
  shape?: number;
  /** More words to find it by, in English. */
  words?: string;
}

/** Every symbol; of those that look the same, the most common one comes first. */
export const SYMBOLS = data as TexSymbol[];

const CARET = /(?<=[{[])\|(?=[}\]])/;

/** What a symbol writes, and where the caret goes in it. */
export function insertionOf(symbol: TexSymbol): { text: string; caret: number } {
  const text = symbol.command.replace(CARET, "");
  const caret = symbol.command.search(CARET);
  return { text, caret: caret === -1 ? text.length : caret };
}

/**
 * TeX to write before `next`: a command that ends in a letter gets a space before another
 * letter, which would otherwise become part of it.
 */
export function apart(tex: string, next: string): string {
  return /\\[A-Za-z]+$/.test(tex) && /^[A-Za-z]/.test(next) ? `${tex} ` : tex;
}

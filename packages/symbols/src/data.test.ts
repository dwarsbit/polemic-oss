import katex from "katex";
import { describe, expect, it } from "vitest";
import model from "./data/model.json";
import de from "./data/names/de.json";
import en from "./data/names/en.json";
import es from "./data/names/es.json";
import fr from "./data/names/fr.json";
import nl from "./data/names/nl.json";
import signs from "./data/signs.json";
import { apart, insertionOf, SYMBOLS, type TexSymbol } from "./symbols";

const symbol = (command: string) =>
  SYMBOLS.find((one) => one.command === command) as TexSymbol;

describe("the list", () => {
  it("has every symbol once, with a sign and a name in each language", () => {
    expect(new Set(SYMBOLS.map(({ command }) => command)).size).toBe(SYMBOLS.length);
    for (const names of [en, nl, de, fr, es]) {
      expect(names).toHaveLength(SYMBOLS.length);
      expect(names.every((name) => name.trim() !== "")).toBe(true);
    }
    expect(signs).toHaveLength(SYMBOLS.length);
    for (const [width, height, path] of signs as [number, number, string][]) {
      expect(width).toBeGreaterThan(0);
      expect(height).toBeGreaterThan(0);
      expect(path).toMatch(/^m[- \d]/);
    }
  });

  it("gives every shape of the recognizer a symbol", () => {
    const shapes = new Set(SYMBOLS.flatMap(({ shape }) => shape ?? []));
    expect(new Set(model.shapes)).toEqual(shapes);
  });

  it("marks what KaTeX can show", () => {
    for (const one of SYMBOLS.filter(({ katex }) => katex)) {
      const tex = insertionOf(one).text.replaceAll("{}", "{x}");
      expect(() => katex.renderToString(tex), one.command).not.toThrow();
      expect(one.text).toBeUndefined();
    }
  });
});

describe("what a symbol writes", () => {
  it("puts the caret after a command and inside one with a place to write", () => {
    expect(insertionOf(symbol("\\alpha"))).toEqual({ text: "\\alpha", caret: 6 });
    expect(insertionOf(symbol("\\hat{|}"))).toEqual({ text: "\\hat{}", caret: 5 });
    expect(insertionOf(symbol("\\frac{|}{}"))).toEqual({
      text: "\\frac{}{}",
      caret: 6,
    });
    expect(insertionOf(symbol("\\|"))).toEqual({ text: "\\|", caret: 2 });
  });

  it("keeps a command apart from a letter after it", () => {
    expect(apart("\\alpha", "x")).toBe("\\alpha ");
    expect(apart("\\alpha", "}")).toBe("\\alpha");
    expect(apart("\\alpha", "")).toBe("\\alpha");
    expect(apart("\\mathbb{R}", "x")).toBe("\\mathbb{R}");
  });
});

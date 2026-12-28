import { describe, expect, it } from "vitest";
import file from "./data/model.json";
import en from "./data/names/en.json";
import nl from "./data/names/nl.json";
import { DRAWINGS } from "./drawings";
import { matches, search, type Offers } from "./find";
import { likelihoods, picture, readModel } from "./recognize";
import { SYMBOLS } from "./symbols";

const listing = { names: nl, english: en };
const commands = (found: number[]) => found.map((index) => SYMBOLS[index]!.command);
const find = (query: string, offers?: Offers) =>
  commands(search(query, listing, offers));

describe("search", () => {
  it("finds a command, whole or its start", () => {
    expect(find("\\sqsubseteq")[0]).toBe("\\sqsubseteq");
    expect(find("sqsubseteq")[0]).toBe("\\sqsubseteq");
    expect(find("\\sqsub")).toEqual(
      expect.arrayContaining(["\\sqsubset", "\\sqsubseteq"]),
    );
  });

  it("tells small letters from capitals", () => {
    expect(find("\\Gamma")[0]).toBe("\\Gamma");
    expect(find("gamma")[0]).toBe("\\gamma");
    expect(find("Gamma")[0]).toBe("\\Gamma");
  });

  it("finds a name in the interface's language and in English", () => {
    const index = SYMBOLS.findIndex(({ command }) => command === "\\sqsubseteq");
    expect(find(nl[index]!)[0]).toBe("\\sqsubseteq");
    expect(find(en[index]!)[0]).toBe("\\sqsubseteq");
  });

  it("doesn't need accents or the words in their order", () => {
    expect(find("beta")).toContain("\\beta");
    expect(find("equal subset square")).toContain("\\sqsubseteq");
  });

  it("leaves out what the app has no use for", () => {
    expect(find("llbracket")).toContain("\\llbracket");
    expect(find("euro")).toContain("\\texteuro");
    expect(find("euro", (symbol) => !symbol.text)).toEqual([]);
  });

  it("finds nothing for nothing", () => {
    expect(find("  ")).toEqual([]);
    expect(find("xyzzy")).toEqual([]);
  });
});

describe("drawing", () => {
  const model = readModel(file);
  const look = (command: string) =>
    likelihoods(model, picture(DRAWINGS[command]!, 300, 300));

  it("knows most drawings at once and nearly all in the list", () => {
    const missed: string[] = [];
    const later: string[] = [];
    for (const command of Object.keys(DRAWINGS)) {
      const shares = look(command);
      const { shape } = SYMBOLS.find((symbol) => symbol.command === command)!;
      const place = shares.filter((share) => share > shares[shape!]!).length;
      if (place > 8) missed.push(command);
      else if (place > 0) later.push(command);
    }
    expect(Object.keys(DRAWINGS)).toHaveLength(34);
    expect(missed.length, missed.join(" ")).toBeLessThanOrEqual(2);
    expect(later.length, later.join(" ")).toBeLessThanOrEqual(1);
  }, 30_000); // It reads 34 drawings: slow on a busy CI runner.

  it("gives the symbols that look the same together, and then others", () => {
    const { best, others } = matches(look("\\perp"));
    expect(commands(best)).toEqual(expect.arrayContaining(["\\perp", "\\bot"]));
    expect(others.length).toBeGreaterThanOrEqual(4);
    expect(commands(others)).not.toContain("\\bot");
  });

  it("offers only what the app can show", () => {
    const { best, others } = matches(look("\\lightning"), (symbol) => !!symbol.katex);
    expect([...best, ...others].every((index) => SYMBOLS[index]!.katex)).toBe(true);
  });

  it("doesn't mind where on the sheet and how large a drawing is", () => {
    const small = DRAWINGS["\\oplus"]!.map((stroke) =>
      stroke.map(([x, y]): [number, number] => [x / 2 + 20, y / 2 + 90]),
    );
    const { best } = matches(likelihoods(model, picture(small, 300, 300)));
    expect(commands(best)).toContain("\\oplus");
  });
});

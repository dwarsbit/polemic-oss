import { beforeEach, describe, expect, it, vi } from "vitest";
import { parseBibEntries } from "@/lib/bib-entries";
import { renderCitations } from "@/lib/citation-preview";
import { paperEntry, type LookedUpWork } from "@/lib/paper-search";
import {
  highlightedPassages,
  latexPassage,
  passageAt,
  PASSAGE_LINE,
  planPassageLine,
  printedExample,
} from "@/lib/passages";

const accountLookup = vi.hoisted(() => vi.fn());
vi.mock("@/lib/tauri", () => ({ accountLookup }));

const republic: LookedUpWork = {
  type: "book",
  author: ["Plato"],
  editor: [],
  title: "Republic",
  year: "1892",
  container: "",
  publisher: "Oxford University Press",
  place: "",
  volume: "",
  issue: "",
  pages: "",
  doi: "",
  url: "",
  isbn: "",
  arxiv: "",
  pmid: "",
};
const tex = (options: string) => [
  `\\documentclass{article}\n\\usepackage[${options}]{biblatex}\n\\begin{document}`,
];
const fieldsOf = (work: LookedUpWork, texTexts: string[]) =>
  Object.fromEntries(
    paperEntry(work, [], texTexts).fields.map((field) => [field.name, field.value]),
  );

describe("an entry whose passages have their own numbers", () => {
  it("gets a short title where the style prints it well", () => {
    expect(paperEntry(republic, [], tex("style=authoryear")).raw).toBe(
      "@book{plato1892,\n  author = {Plato},\n  title = {Republic},\n  year = {1892},\n  publisher = {Oxford University Press},\n  shorthand = {Rep.},\n  pagination = {none},\n}\n",
    );
    for (const style of ["authoryear-comp", "authortitle", "verbose-ibid"])
      expect(fieldsOf(republic, tex(`style=${style}`)).shorthand).toBe("Rep.");
    for (const style of ["numeric", "alphabetic", "apa", "ieee", "chicago-authordate"])
      expect(fieldsOf(republic, tex(`style=${style}`))).toMatchObject({
        pagination: "none",
      });
    for (const style of ["numeric", "apa", "mla", "chicago-authordate"])
      expect(fieldsOf(republic, tex(`style=${style}`)).shorthand).toBeUndefined();
  });

  it("stays as it is without biblatex, and for other works", () => {
    expect(fieldsOf(republic, ["\\usepackage{natbib}"]).pagination).toBeUndefined();
    const other = { ...republic, author: ["Okafor, Nkem"], title: "Screen or paper" };
    expect(fieldsOf(other, tex("style=authoryear")).pagination).toBeUndefined();
  });

  it("takes what the binder says over what we know", () => {
    const style = tex("style=authoryear");
    expect(
      fieldsOf({ ...republic, numbering: "stephanus", shorthand: "Resp." }, style),
    ).toMatchObject({ shorthand: "Resp." });
    expect(
      fieldsOf({ ...republic, numbering: "pages" }, style).pagination,
    ).toBeUndefined();
  });

  it("shows its short title in the preview", () => {
    const entry = paperEntry(republic, [], tex("style=authoryear"));
    expect(renderCitations(entry, "authoryear", 1).map((c) => c.output)).toEqual([
      "(Rep.)",
      "Plato (Rep.)",
    ]);
  });
});

describe("the line that leaves the comma out", () => {
  const entry = paperEntry(republic, [], tex("style=authoryear"));

  it("goes after the one that loads biblatex", () => {
    const content = `% \\usepackage{biblatex}\n${tex("style=authoryear")[0]}`;
    const plan = planPassageLine([
      { file: "chapter.tex", content: "Text." },
      { file: "main.tex", content },
    ])!;
    expect(plan.file).toBe("main.tex");
    const next =
      content.slice(0, plan.edit.from) + plan.edit.insert + content.slice(plan.edit.to);
    expect(next).toContain(`]{biblatex}\n${PASSAGE_LINE}\n\\begin{document}`);
    expect(planPassageLine([{ file: "main.tex", content: next }])).toBeNull();
  });

  it("is offered only where it helps", () => {
    expect(planPassageLine([{ file: "a.tex", content: "\\usepackage{x}" }])).toBeNull();
    expect(printedExample(entry)).toEqual({ short: "Rep.", passage: "514a" });
    expect(printedExample(paperEntry(republic, [], []))).toBeNull();
  });
});

describe("passages while you type", () => {
  it("knows the work a passage is typed for", () => {
    expect(passageAt("See \\parencite[51", "]{republic}.")).toEqual({
      key: "republic",
      typed: "51",
    });
    expect(passageAt("\\textcite[see][", "]{ republic }")).toEqual({
      key: "republic",
      typed: "",
    });
    expect(passageAt("\\cite", "{republic}")).toBeNull();
    expect(passageAt("\\cite[51", "")).toBeNull();
    expect(passageAt("\\includegraphics[wi", "]{plot}")).toBeNull();
    expect(latexPassage("518c–d")).toBe("518c--d");
  });

  beforeEach(() => accountLookup.mockReset());

  it("finds the highlighted ones in the edition you cite", async () => {
    const work = (year: string, ref: string) => ({
      ...republic,
      year,
      binder: "b1",
      binderName: "Plato's images",
      item: year,
      path: "",
      version: "1",
      passages: [{ ref, text: "Behold!" }],
    });
    accountLookup.mockResolvedValue({
      status: 200,
      body: { works: [work("1992", "327a"), work("1892", "514a")] },
    });
    const entry = (author: string, title: string) =>
      parseBibEntries(`@book{x, author={${author}}, title={${title}}, year=1892}`)
        .entries[0];
    expect(await highlightedPassages(entry("Plato", "Republic"))).toEqual({
      title: "Republic",
      binder: "Plato's images",
      passages: [{ ref: "514a", text: "Behold!" }],
    });
    // Asked once a minute, and never for a work cited by its pages.
    await highlightedPassages(entry("Plato", "Republic"));
    expect(await highlightedPassages(entry("Okafor, Nkem", "Paper"))).toBeNull();
    expect(accountLookup).toHaveBeenCalledTimes(1);
  });

  it("says nothing when signed out", async () => {
    accountLookup.mockResolvedValue({ status: 401, body: {} });
    const [entry] = parseBibEntries("@book{y, author={Plato}, title={Meno}}").entries;
    expect(await highlightedPassages(entry)).toBeNull();
  });
});

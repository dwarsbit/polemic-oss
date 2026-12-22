import { describe, expect, it } from "vitest";
import {
  citationsInLatex,
  rewordingEdit,
  citeCommands,
  worksOf,
} from "./citation-check";

const doc = (body: string) =>
  `\\documentclass{article}\n\\usepackage{biblatex}\n\\begin{document}\n${body}\n\\end{document}\n`;

describe("citing commands", () => {
  it("reads the keys and the page note of each kind of \\cite", () => {
    const source =
      "\\cite{a} \\citep[p.~31]{b} \\parencite[see][31--33]{c,d} \\textcite[\\pno~4]{e} " +
      "\\autocites[3]{f}[5]{g} \\citeauthor{h} \\nocite{*} % \\cite{no}\n\\footcite[chap.~3]{i}";
    expect(citeCommands(source).map((c) => [c.raw, c.items])).toEqual([
      ["\\cite{a}", [{ key: "a", locator: "" }]],
      ["\\citep[p.~31]{b}", [{ key: "b", locator: "p. 31" }]],
      [
        "\\parencite[see][31--33]{c,d}",
        [
          { key: "c", locator: "" },
          { key: "d", locator: "31–33" },
        ],
      ],
      ["\\textcite[\\pno~4]{e}", [{ key: "e", locator: "p. 4" }]],
      [
        "\\autocites[3]{f}[5]{g}",
        [
          { key: "f", locator: "3" },
          { key: "g", locator: "5" },
        ],
      ],
      ["\\footcite[chap.~3]{i}", [{ key: "i", locator: "chap. 3" }]],
    ]);
  });
});

describe("the citations of a LaTeX file", () => {
  it("gives each its sentence, as the reader sees it, and where it stands", () => {
    const source = doc(
      "Mill's \\emph{defense} rests on our fallibility. To silence an opinion is to assume\nthat we cannot be wrong about it~\\cite[p.~4]{mill1859}. No majority may.\n\n" +
        "\\textcite{berlin1958} later called this the negative concept, and Tocqueville feared it \\parencite[254]{tocqueville1835}.",
    );
    const found = citationsInLatex(source);
    expect(found.map((c) => [c.sentence, c.before, c.items[0]!.locator])).toEqual([
      [
        "To silence an opinion is to assume that we cannot be wrong about it.",
        "Mill's defense rests on our fallibility.",
        "p. 4",
      ],
      // Where one citation leads the sentence, both back all of it.
      ["later called this the negative concept, and Tocqueville feared it.", "", ""],
      ["later called this the negative concept, and Tocqueville feared it.", "", "254"],
    ]);
    expect(source.slice(found[0]!.from, found[0]!.to)).toBe("\\cite[p.~4]{mill1859}");
    expect(found[0]!.line).toBe(5);
    expect(found[0]!.nth).toBe(0);
  });

  it("finds quotes in every way LaTeX writes them", () => {
    const found = citationsInLatex(
      doc(
        "As Mill puts it, ``the peculiar evil of silencing an opinion is that it robs the human race'' \\cite[p.~2]{mill1859}.\n\n" +
          "Even a false opinion is worth hearing: \\enquote{He who knows only his own side of the case, knows little of that} \\cite[p.~5]{mill1859}.\n\n" +
          "\\begin{quote}\nAll silencing of discussion is an assumption of infallibility. \\cite[p.~4]{mill1859}\n\\end{quote}\n\n" +
          "\\begin{displayquote}\nNo one pretends that actions should be as free as opinions.\n\\end{displayquote}\n\\cite[p.~6]{mill1859}\n\nMill goes on.",
      ),
    );
    expect(found.map((c) => c.quotes)).toEqual([
      ["the peculiar evil of silencing an opinion is that it robs the human race"],
      ["He who knows only his own side of the case, knows little of that"],
      ["All silencing of discussion is an assumption of infallibility."],
      ["No one pretends that actions should be as free as opinions."],
    ]);
  });

  it("hangs a bare citation in a footnote on the sentence it stands after", () => {
    const found = citationsInLatex(
      doc(
        "Mill names a limit: opinions lose their immunity when they incite\\footnote{See \\cite[p.~6]{mill1859}.} a mischievous act. " +
          "Locke excluded atheists.\\footnote{Locke argues this at length in the Letter \\cite[p.~2]{locke1689}.}",
      ),
    );
    expect(found.map((c) => [c.items[0]!.key, c.sentence])).toEqual([
      ["mill1859", "Mill names a limit: opinions lose their immunity when they incite"],
      ["locke1689", "Locke argues this at length in the Letter."],
    ]);
  });

  it("leaves out the preamble, comments and what isn't read as text", () => {
    const found = citationsInLatex(
      "\\documentclass{article}\n\\newcommand{\\mill}{\\cite{mill1859}}\n\\begin{document}\n" +
        "% An old line \\cite{old}.\nA claim \\cite{kept}.\n\\nocite{more}\n\\end{document}\nAfter the end \\cite{after}.",
    );
    expect(found.map((c) => c.items[0]!.key)).toEqual(["kept"]);
  });

  it("tells the same command twice apart", () => {
    const found = citationsInLatex(
      doc("One claim \\cite{a}. Another claim \\cite{a}."),
    );
    expect(found.map((c) => [c.raw, c.nth])).toEqual([
      ["\\cite{a}", 0],
      ["\\cite{a}", 1],
    ]);
  });
});

describe("the works of the .bib files", () => {
  it("gives the details Binder is searched with", () => {
    const works = worksOf([
      "@book{mill1859,\n  author = {Mill, John Stuart and Taylor, Harriet},\n  title = {On {Liberty}},\n  year = 1859,\n  doi = {10.1000/liberty}\n}\n" +
        '@article{muller2020, author = "M{\\"u}ller, Jan and others", title = {Wahrheit \\& Methode}, date = {2020-05-01}}',
      "@book{mill1859, title = {Another}}",
    ]);
    expect(works.get("mill1859")).toEqual({
      author: ["Mill, John Stuart", "Taylor, Harriet"],
      year: "1859",
      source: {
        work: {
          doi: "10.1000/liberty",
          title: "On Liberty",
          year: "1859",
          author: "Mill, John Stuart",
        },
      },
    });
    expect(works.get("muller2020")).toMatchObject({
      author: ["Müller, Jan"],
      year: "2020",
      source: { work: { title: "Wahrheit & Methode" } },
    });
  });
});

describe("rewordingEdit", () => {
  const put = (source: string, from: string, to: string) => {
    const edit = rewordingEdit(source, source.indexOf("\\parencite"), from, to);
    return edit && source.slice(0, edit.from) + edit.insert + source.slice(edit.to);
  };

  it("replaces a sentence before its citation, across a line break", () => {
    const source =
      "Intro.\n\nMill says truth\nalways wins \\parencite[34]{mill1859}. More.\n";
    expect(
      put(
        source,
        "Mill says truth always wins.",
        "Mill doubts that truth always wins.",
      ),
    ).toBe(
      "Intro.\n\nMill doubts that truth always wins \\parencite[34]{mill1859}. More.\n",
    );
  });

  it("replaces a quote and writes what LaTeX reads as its own plainly", () => {
    const source = "He calls it \\enquote{a loss of 50 percent} \\parencite{mill1859}.";
    expect(put(source, "a loss of 50 percent", "a loss of 50% & more")).toBe(
      "He calls it \\enquote{a loss of 50\\% \\& more} \\parencite{mill1859}.",
    );
  });

  it("leaves words alone that have commands in them or stand in another paragraph", () => {
    expect(
      put(
        "Mill says \\emph{truth} wins \\parencite{mill1859}.",
        "Mill says truth wins.",
        "x",
      ),
    ).toBeNull();
    expect(
      put(
        "Mill says truth wins.\n\nSo \\parencite{mill1859}.",
        "Mill says truth wins.",
        "x",
      ),
    ).toBeNull();
  });
});

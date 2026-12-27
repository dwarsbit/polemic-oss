import { lacks } from "@scholarkit/assistant";
import { describe, expect, it } from "vitest";
import { applyEdits } from "@/lib/changes";
import {
  entryChange,
  entryWorks,
  foundEdits,
  keyFlags,
  type EntryWork,
} from "@/lib/reference-check";

const REPORT = [
  "@techreport{dellavigna2020,",
  "  author      = {DellaVigna, Stefano and Linos, Elizabeth},",
  "  title       = {{RCTs} to Scale},",
  "  institution = {National Bureau of Economic Research},",
  "  number      = {27594},",
  "  year        = {2020},",
  "  doi         = {10.3386/w27594}",
  "}",
].join("\n");
const works = (text: string) => entryWorks([{ file: "references.bib", text }]);
const version = {
  type: "article",
  author: ["DellaVigna, Stefano"],
  editor: [],
  title: "RCTs to Scale",
  year: "2022",
  container: "Law & Econometrica",
  publisher: "The Econometric Society",
  place: "",
  volume: "90",
  issue: "1",
  pages: "81-116",
  doi: "10.3982/ecta18709",
  url: "",
  isbn: "",
  arxiv: "",
  pmid: "",
};
const put = (
  text: string,
  work: EntryWork,
  kind: "doi" | "published",
  found = version,
) => applyEdits(text, foundEdits(text, work, { kind, version: found })!);

describe("entryWorks", () => {
  it("reads an entry's details, and takes the first of two with one key", () => {
    const [work, ...others] = works(`${REPORT}\n\n@book{dellavigna2020, title = {X}}`);
    expect(others).toEqual([]);
    expect(work).toMatchObject({
      id: "dellavigna2020",
      title: "RCTs to Scale",
      author: "DellaVigna",
      year: "2020",
      doi: "10.3386/w27594",
      kind: "",
      source: REPORT,
    });
    expect(lacks(work!)).toBe("published");
  });

  it("finds an arXiv ID however the entry says it", () => {
    const ids = works(
      [
        "@misc{a, title={A}, eprint={1706.03762v5}, archivePrefix={arXiv}}",
        "@article{b, title={B}, journal={arXiv preprint arXiv:1810.04805}, year={2018}}",
        "@online{c, title={C}, url={https://arxiv.org/abs/hep-th/9711200}}",
        "@article{d, title={D}, eprint={1234567}, eprinttype={pubmed}, journal={Cell}}",
      ].join("\n"),
    );
    expect(ids.map(({ arxiv }) => arxiv)).toEqual([
      "1706.03762",
      "1810.04805",
      "hep-th/9711200",
      "",
    ]);
    expect(ids[3]!.pmid).toBe("1234567");
    expect(ids.map((work) => lacks(work))).toEqual([
      "published",
      "published",
      "published",
      "doi",
    ]);
  });

  it("leaves a web page alone, and reads a DOI from an address", () => {
    const [page, paper] = works(
      "@misc{p, title={P}, howpublished={Blog}}\n@article{q, title={Q}, url={https://doi.org/10.1/a_b}}",
    );
    expect(lacks(page!)).toBeNull();
    expect(paper!.doi).toBe("10.1/a_b");
  });
});

describe("foundEdits", () => {
  it("makes a working paper the published article, and keeps the rest", () => {
    const before = `% My sources\n${REPORT}\n`;
    expect(put(before, works(before)[0]!, "published")).toBe(
      [
        "% My sources",
        "@article{dellavigna2020,",
        "  author      = {DellaVigna, Stefano and Linos, Elizabeth},",
        "  title       = {{RCTs} to Scale},",
        "  number      = {1},",
        "  year        = {2022},",
        "  doi         = {10.3982/ecta18709},",
        "  journal     = {Law \\& Econometrica},",
        "  volume      = {90},",
        "  pages       = {81--116},",
        "}",
        "",
      ].join("\n"),
    );
  });

  it("drops what names the preprint and nothing else", () => {
    const text = [
      "@online{a,",
      "  title = {A},",
      "  date = {2018-06-01},",
      "  eprint = {1706.03762},",
      "  eprinttype = {arxiv},",
      "  url = {https://arxiv.org/abs/1706.03762},",
      "  note = {Read for chapter 2},",
      "  keywords = {nudges},",
      "}",
    ].join("\n");
    expect(
      put(text, works(text)[0]!, "published", { ...version, volume: "", issue: "" }),
    ).toBe(
      [
        "@article{a,",
        "  title = {A},",
        "  date = {2022},",
        "  note = {Read for chapter 2},",
        "  keywords = {nudges},",
        "  journal = {Law \\& Econometrica},",
        "  pages = {81--116},",
        "  doi = {10.3982/ecta18709},",
        "}",
      ].join("\n"),
    );
  });

  it("adds only a DOI, and to several entries at once", () => {
    const text = "@article{a,\n  title = {A}\n}\n@article{b,\n  title = {B},\n}\n";
    const edits = works(text).flatMap((work) =>
      foundEdits(text, work, { kind: "doi", version })!,
    );
    expect(applyEdits(text, edits)).toBe(
      "@article{a,\n  title = {A},\n  doi = {10.3982/ecta18709},\n}\n" +
        "@article{b,\n  title = {B},\n  doi = {10.3982/ecta18709},\n}\n",
    );
  });

  it("finds the entry again after the file changed, or says that it is gone", () => {
    const [work] = works(REPORT);
    expect(put(`@misc{x}\n${REPORT}`, work!, "doi")).toContain(
      "doi         = {10.3982/ecta18709}",
    );
    expect(foundEdits("@misc{x}", work!, { kind: "doi", version })).toBeNull();
  });

  it("shows the change of the entry alone", () => {
    const change = entryChange(works(`@misc{x}\n${REPORT}`)[1]!, {
      kind: "published",
      version,
    })!;
    expect(change.before).toBe(REPORT);
    expect(change.after.startsWith("@article{dellavigna2020,")).toBe(true);
  });
});

describe("keyFlags", () => {
  const tones = new Map([["b", "bad" as const]]);
  it("marks the key in a citation of several works, and in the .bib file", () => {
    const tex = "Seen \\cite{a,b}. % \\cite{b}";
    expect(
      keyFlags("main.tex", tex, tones).map(({ from, to }) => [
        from,
        tex.slice(from, to),
      ]),
    ).toEqual([[13, "b"]]);
    const bib = "@misc{a}\n@misc{b, title={b}}";
    expect(keyFlags("r.bib", bib, tones)).toEqual([
      { from: 15, to: 16, tone: "bad", selected: false },
    ]);
  });
});

import { describe, expect, it } from "vitest";
import { lookedUpDraft, parseLookupId } from "./bib-lookup";
import type { LookedUpWork } from "./paper-search";

describe("parseLookupId", () => {
  it("reads bare, prefixed and linked DOIs", () => {
    const expected = { kind: "doi", id: "10.1145/3292500.3330701" };
    expect(parseLookupId("10.1145/3292500.3330701")).toEqual(expected);
    expect(parseLookupId(" doi:10.1145/3292500.3330701 ")).toEqual(expected);
    expect(parseLookupId("https://doi.org/10.1145/3292500.3330701")).toEqual(expected);
    expect(parseLookupId("https://dx.doi.org/10.1145%2F3292500.3330701")).toEqual(
      expected,
    );
  });

  it("reads arXiv IDs in every common spelling", () => {
    const expected = { kind: "arxiv", id: "1706.03762" };
    expect(parseLookupId("1706.03762")).toEqual(expected);
    expect(parseLookupId("arXiv:1706.03762v5")).toEqual(expected);
    expect(parseLookupId("https://arxiv.org/abs/1706.03762")).toEqual(expected);
    expect(parseLookupId("https://arxiv.org/pdf/1706.03762v7.pdf")).toEqual(expected);
    expect(parseLookupId("10.48550/arXiv.1706.03762")).toEqual(expected);
    expect(parseLookupId("https://doi.org/10.48550/arXiv.1706.03762")).toEqual(
      expected,
    );
  });

  it("reads old-style arXiv IDs", () => {
    expect(parseLookupId("hep-th/9901001")).toEqual({
      kind: "arxiv",
      id: "hep-th/9901001",
    });
    expect(parseLookupId("arXiv:math.gt/0309136")).toEqual({
      kind: "arxiv",
      id: "math.GT/0309136",
    });
  });

  it("reads PubMed IDs only with PMID or a link, and PubMed Central IDs", () => {
    const expected = { kind: "pubmed", id: "31452104" };
    expect(parseLookupId("PMID:31452104")).toEqual(expected);
    expect(parseLookupId("pmid 31452104")).toEqual(expected);
    expect(parseLookupId("https://pubmed.ncbi.nlm.nih.gov/31452104/")).toEqual(
      expected,
    );
    expect(parseLookupId("PMC6744368")).toEqual({ kind: "pubmed", id: "PMC6744368" });
    expect(parseLookupId("https://pmc.ncbi.nlm.nih.gov/articles/PMC6744368/")).toEqual({
      kind: "pubmed",
      id: "PMC6744368",
    });
    expect(parseLookupId("31452104")).toBeNull();
  });

  it("reads ISBNs whose check digit fits", () => {
    const expected = { kind: "isbn", id: "9780201134476" };
    expect(parseLookupId("978-0-201-13447-6")).toEqual(expected);
    expect(parseLookupId("ISBN 978 0 201 13447 6")).toEqual(expected);
    expect(parseLookupId("ISBN-10: 0-201-13447-0")).toEqual({
      kind: "isbn",
      id: "0201134470",
    });
    expect(parseLookupId("978-0-201-13447-5")).toBeNull();
  });

  it("rejects anything else", () => {
    expect(parseLookupId("")).toBeNull();
    expect(parseLookupId("attention is all you need")).toBeNull();
    expect(parseLookupId("10.12/short")).toBeNull();
    expect(parseLookupId("10.1000/abc def")).toBeNull();
    expect(parseLookupId("1234")).toBeNull();
  });
});

const work = (extra: Partial<LookedUpWork> = {}): LookedUpWork => ({
  type: "article",
  author: ["Knuth, D. E."],
  editor: [],
  title: "Literate Programming",
  year: "1984",
  container: "The Computer Journal",
  publisher: "Oxford University Press (OUP)",
  place: "",
  volume: "27",
  issue: "2",
  pages: "97-111",
  doi: "10.1093/comjnl/27.2.97",
  url: "",
  isbn: "",
  arxiv: "",
  pmid: "",
  ...extra,
});

describe("lookedUpDraft", () => {
  const get = (draft: { fields: { name: string; value: string }[] }, name: string) =>
    draft.fields.find((f) => f.name === name)?.value;

  it("writes the work's fields with a key no entry has", () => {
    const draft = lookedUpDraft(work(), ["knuth1984"], {
      kind: "doi",
      id: "10.1093/comjnl/27.2.97",
    });
    expect(draft.key).toBe("knuth19842");
    expect(draft.type).toBe("article");
    expect(get(draft, "journal")).toBe("The Computer Journal");
    expect(get(draft, "pages")).toBe("97--111");
    expect(get(draft, "doi")).toBe("10.1093/comjnl/27.2.97");
  });

  it("keeps the ID it was found by when the source left it out", () => {
    const preprint = lookedUpDraft(
      work({ type: "other", author: ["Vaswani, Ashish"], year: "2017", doi: "" }),
      [],
      { kind: "arxiv", id: "1706.03762" },
    );
    expect(preprint.key).toBe("vaswani2017");
    expect(get(preprint, "eprint")).toBe("1706.03762");
    expect(get(preprint, "archiveprefix")).toBe("arXiv");

    const book = lookedUpDraft(work({ type: "book", doi: "" }), [], {
      kind: "isbn",
      id: "9780201134476",
    });
    expect(book.type).toBe("book");
    expect(get(book, "isbn")).toBe("9780201134476");

    const paper = lookedUpDraft(work(), [], { kind: "pubmed", id: "31452104" });
    expect(get(paper, "pmid")).toBe("31452104");
  });
});

// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

const { accountLookup } = vi.hoisted(() => ({ accountLookup: vi.fn() }));
vi.mock("@/lib/tauri", () => ({ accountLookup }));

import {
  binderChoice,
  byBinder,
  searchBinders,
  setBindersOn,
  type BinderWork,
} from "@/lib/binders";
import { paperEntry } from "@/lib/paper-search";

const work = (extra: Partial<BinderWork> = {}): BinderWork => ({
  type: "article",
  author: ["Okafor, Nkem", "Brandt, Sofie"],
  editor: [],
  title: "Screen or paper: how first-year students read course texts",
  year: "2021",
  container: "Journal of Higher Education Research",
  publisher: "",
  place: "",
  volume: "14",
  issue: "2",
  pages: "112-131",
  doi: "10.1000/jher.2021.0042",
  url: "",
  isbn: "",
  arxiv: "",
  pmid: "",
  binder: "reading",
  binderName: "Reading habits",
  item: "file-1",
  path: "items/Screen or paper.md",
  version: "v1",
  ...extra,
});

const answer = (path: string) => {
  if (path.startsWith("/api/lookup/binders/works"))
    return { status: 200, body: { works: [work()] } };
  return {
    status: 200,
    body: {
      binders: [
        {
          id: "reading",
          name: "Reading habits",
          owner: { id: "me", name: "Me" },
          shared: false,
          works: 1,
        },
        {
          id: "thesis",
          name: "Thesis",
          owner: { id: "me", name: "Me" },
          shared: false,
          works: 2,
        },
      ],
    },
  };
};

beforeEach(() => {
  localStorage.clear();
  setBindersOn(true);
  accountLookup.mockReset();
  accountLookup.mockImplementation((path: string) => Promise.resolve(answer(path)));
});

describe("citing from binders", () => {
  it("searches the binders through the server's lookups", async () => {
    expect(await searchBinders(" okafor ")).toEqual([work()]);
    expect(accountLookup).toHaveBeenCalledWith("/api/lookup/binders/works?q=okafor");
  });

  it("leaves out the binders Cursive or Binder turned off, and all when off", async () => {
    localStorage.setItem(
      "scholarkit.binders",
      JSON.stringify({ on: true, off: ["reading"] }),
    );
    setBindersOn(true);
    expect(binderChoice()).toEqual({ on: true, off: ["reading"] });
    await searchBinders("okafor");
    expect(accountLookup).toHaveBeenLastCalledWith(
      "/api/lookup/binders/works?q=okafor&binders=thesis",
    );
    setBindersOn(false);
    accountLookup.mockClear();
    expect(await searchBinders("okafor")).toEqual([]);
    expect(accountLookup).not.toHaveBeenCalled();
    // The binders left out stay as they were.
    expect(JSON.parse(localStorage.getItem("scholarkit.binders")!)).toEqual({
      on: false,
      off: ["reading"],
    });
  });

  it("groups works by binder, best binder first", () => {
    const groups = byBinder([
      work(),
      work({ binder: "thesis", binderName: "Thesis", item: "file-9" }),
      work({ item: "file-2" }),
    ]);
    expect(groups.map((group) => [group.name, group.works.length])).toEqual([
      ["Reading habits", 2],
      ["Thesis", 1],
    ]);
  });

  it("adds a binder's work as BibTeX, as a paper", () => {
    const entry = paperEntry(work(), ["okafor2021"]);
    expect(entry.key).not.toBe("okafor2021");
    expect(entry.raw).toContain("journal = {Journal of Higher Education Research}");
    expect(entry.raw).toContain("pages = {112--131}");
  });
});

import { describe, expect, it, vi } from "vitest";
import {
  applyDocumentSettings,
  readDocumentSettings,
  type DocumentSettings,
} from "./document-settings";

const MAIN = `\\documentclass[11pt,a4paper,twoside]{article}
\\usepackage{amsmath}
\\usepackage{graphicx}
% custom setup
\\newcommand{\\foo}{bar}
\\title{Original}
\\author{A.~Author}

\\begin{document}
\\maketitle
Body.
\\end{document}
`;

describe("settings past a commented \\begin{document}", () => {
  const src =
    "\\documentclass{article}\n% \\begin{document} later\n\\title{Real}\n" +
    "\\begin{document}\nBody.\n\\end{document}\n";

  it("reads the whole preamble", () => {
    expect(readDocumentSettings(src)?.title).toBe("Real");
  });

  it("rewrites the whole preamble", () => {
    const settings = readDocumentSettings(src)!;
    const out = applyDocumentSettings(src, { ...settings, title: "New" });
    expect(out).toContain("\\title{New}");
    expect(out).not.toContain("\\title{Real}");
    expect(out).toContain("% \\begin{document} later");
  });
});

describe("readDocumentSettings", () => {
  it("reads class, options, metadata, and package count", () => {
    const s = readDocumentSettings(MAIN);
    expect(s).not.toBeNull();
    expect(s!.className).toBe("article");
    expect(s!.fontSize).toBe("11pt");
    expect(s!.paper).toBe("a4paper");
    expect(s!.twoColumn).toBe(false);
    expect(s!.draft).toBe(false);
    // Unmanaged options surface verbatim.
    expect(s!.customOptions).toBe("twoside");
    expect(s!.title).toBe("Original");
    expect(s!.author).toBe("A.~Author");
    expect(s!.date).toBe("");
    expect(s!.packageCount).toBe(2);
  });

  it("returns null without a documentclass or document env", () => {
    expect(readDocumentSettings("no preamble here\n")).toBeNull();
    expect(readDocumentSettings("% \\documentclass{article}\n")).toBeNull();
  });
});

describe("applyDocumentSettings", () => {
  const base: Omit<DocumentSettings, "packageCount"> = {
    className: "article",
    fontSize: "11pt",
    paper: "a4paper",
    twoColumn: true,
    draft: true,
    customOptions: "twoside",
    title: "New Title",
    author: "B.~Writer",
    date: "2026-10-02",
    suggestionsInPdf: null,
  };

  it("rebuilds the documentclass line and metadata, keeping the rest", () => {
    const next = applyDocumentSettings(MAIN, base);
    expect(next).not.toBeNull();
    expect(next).toContain(
      "\\documentclass[11pt, a4paper, twocolumn, draft, twoside]{article}",
    );
    expect(next).toContain("\\usepackage{amsmath}");
    expect(next).toContain("% custom setup");
    expect(next).toContain("\\newcommand{\\foo}{bar}");
    expect(next).toContain("\\title{New Title}");
    expect(next).toContain("\\author{B.~Writer}");
    expect(next).toContain("\\date{2026-10-02}");
    expect(next).toContain("\\maketitle");
    expect(next).not.toContain("\\title{Original}");
  });

  it("round-trips through readDocumentSettings", () => {
    const next = applyDocumentSettings(MAIN, base);
    const s = readDocumentSettings(next!);
    expect(s).toEqual({ ...base, packageCount: 2 });
  });

  it("removes metadata and options when emptied", () => {
    const next = applyDocumentSettings(MAIN, {
      ...base,
      fontSize: "",
      paper: "",
      twoColumn: false,
      draft: false,
      customOptions: "",
      title: "",
      author: "",
      date: "",
    });
    expect(next).toContain("\\documentclass{article}");
    expect(next).not.toContain("\\title");
    expect(next).not.toContain("\\author");
    expect(next).not.toContain("twoside");
  });

  it("is idempotent", () => {
    const once = applyDocumentSettings(MAIN, base);
    const twice = applyDocumentSettings(once!, base);
    expect(twice).toBe(once);
  });
});

describe("title, author and date in suggest mode", () => {
  const author = { name: "Leon", initials: "LG" };
  const refused = vi.fn();

  it("suggests what changed, and sets the preamble up", () => {
    const settings = readDocumentSettings(MAIN)!;
    const out = applyDocumentSettings(
      MAIN,
      { ...settings, title: "New" },
      { author, refused },
    )!;
    expect(out).toContain("\\title{\\replaced[id=LG]{New}{Original}}");
    expect(out).toContain("\\author{A.~Author}");
    expect(out).toContain("\\usepackage{changes}");
    // The fields show the text, not the markup, and saving keeps it.
    const again = readDocumentSettings(out)!;
    expect(again.title).toBe("New");
    expect(applyDocumentSettings(out, again)).toBe(out);
  });

  it("leaves a document without changed fields without the setup", () => {
    const settings = readDocumentSettings(MAIN)!;
    const out = applyDocumentSettings(MAIN, settings, { author, refused })!;
    expect(out).not.toContain("{changes}");
  });

  it("refuses a title that can't be a suggestion", () => {
    const settings = readDocumentSettings(MAIN)!;
    const next = { ...settings, title: "Original % x" };
    expect(applyDocumentSettings(MAIN, next, { author, refused })).toBeNull();
    expect(refused).toHaveBeenCalledOnce();
  });

  it("keeps a short title", () => {
    const main = MAIN.replace("\\title{", "\\title[Short]{");
    const settings = readDocumentSettings(main)!;
    expect(applyDocumentSettings(main, { ...settings, title: "New" })).toContain(
      "\\title[Short]{New}",
    );
  });
});

describe("Show suggestions in the PDF", () => {
  const TRACKED =
    "\\documentclass{article}\n\\usepackage{changes}\n\\begin{document}\nHi\n\\end{document}\n";

  it("reads and toggles the final option of changes", () => {
    const settings = readDocumentSettings(TRACKED)!;
    expect(settings.suggestionsInPdf).toBe(true);
    const hidden = applyDocumentSettings(TRACKED, {
      ...settings,
      suggestionsInPdf: false,
    })!;
    expect(hidden).toContain("\\usepackage[final]{changes}");
    expect(readDocumentSettings(hidden)!.suggestionsInPdf).toBe(false);
  });

  it("is absent without the package", () => {
    expect(readDocumentSettings(MAIN)!.suggestionsInPdf).toBeNull();
  });
});

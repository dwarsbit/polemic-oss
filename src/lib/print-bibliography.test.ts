import { describe, expect, it } from "vitest";
import { applyEdits } from "./label-index";
import { planBibliography } from "./print-bibliography";

/** The main file after the fix, or null when there is nothing to add. */
function fixed(main: string, path = "bibliography.bib", source = main) {
  const edits = planBibliography({ mainFile: "main.tex", main, source }, path);
  return edits === null ? null : applyEdits(main, edits);
}

const doc = (body: string, preamble = "", kind = "article") =>
  `\\documentclass{${kind}}\n${preamble}\n\\begin{document}\n${body}\n\\end{document}\n`;

describe("planBibliography", () => {
  it("prints the bibliography at the end of a document without one", () => {
    expect(fixed(doc("See \\cite{a}."))).toBe(
      doc(
        "See \\cite{a}.\n\n\\bibliographystyle{plain}\n\\bibliography{bibliography}\n",
      ),
    );
  });

  it("takes a style that fits natbib, and keeps the one there is", () => {
    expect(fixed(doc("x", "\\usepackage[round]{natbib}"))).toContain(
      "\\bibliographystyle{plainnat}",
    );
    expect(
      fixed(doc("x", "\\bibliographystyle{abbrv}"))?.match(/bibliographystyle/g),
    ).toHaveLength(1);
  });

  it("adds a file that the document doesn't name yet", () => {
    expect(fixed(doc("\\bibliography{refs}"))).toBe(
      doc("\\bibliography{refs,bibliography}"),
    );
    expect(fixed(doc("\\bibliography{}"))).toBe(doc("\\bibliography{bibliography}"));
  });

  it("leaves a document that reads the file alone", () => {
    expect(fixed(doc("\\bibliography{refs, bibliography}"))).toBeNull();
    expect(fixed(doc("\\bibliography{./bibliography.bib}"))).toBeNull();
    expect(
      fixed(doc("\\input{end}"), undefined, doc("\\bibliography{refs}")),
    ).toBeNull();
    expect(fixed(doc("\\begin{thebibliography}{9}\\end{thebibliography}"))).toBeNull();
  });

  it("passes over a command in a comment", () => {
    expect(fixed(doc("% \\bibliography{bibliography}"))).toContain(
      "\n\\bibliography{bibliography}\n",
    );
  });

  it("uses biblatex's commands where it is loaded", () => {
    expect(fixed(doc("x", "\\usepackage{biblatex}"), "refs/all.bib")).toBe(
      "\\documentclass{article}\n\\usepackage{biblatex}\n\\addbibresource{refs/all.bib}\n\\begin{document}\nx\n\n\\printbibliography\n\n\\end{document}\n",
    );
    expect(
      fixed(
        doc(
          "\\printbibliography",
          "\\usepackage{biblatex}\\addbibresource{bibliography.bib}",
        ),
      ),
    ).toBeNull();
  });

  it("gives slides a frame for it", () => {
    expect(fixed(doc("x", "", "beamer"))).toContain(
      "\\begin{frame}[allowframebreaks]{References}\n  \\bibliographystyle{plain}\n  \\bibliography{bibliography}\n\\end{frame}\n",
    );
  });

  it("writes paths from the main file's folder", () => {
    const main = doc("x");
    const at = { mainFile: "paper/main.tex", main, source: main };
    expect(applyEdits(main, planBibliography(at, "paper/refs.bib")!)).toContain(
      "\\bibliography{refs}",
    );
    expect(planBibliography(at, "refs.bib")).toBeNull();
  });

  it("declines a file that isn't a whole document", () => {
    expect(fixed("\\cite{a}\n")).toBeNull();
  });
});

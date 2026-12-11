import { describe, expect, it } from "vitest";
import {
  draftMessages,
  draftOf,
  draftPath,
  fromLines,
  intoColumns,
  jsonIn,
  keepDraft,
  posterFile,
  talkFile,
  tex,
  type PosterOptions,
  type TalkOptions,
} from "./draft";
import { expandPaper, numbersNotIn, readPaper, withoutComments } from "./paper";

const MAIN = String.raw`\documentclass[11pt]{article}
\usepackage[T1]{fontenc}
\usepackage{amsmath,hyperref}
\usepackage{booktabs}
\usepackage[margin=2cm]{geometry}
\newcommand{\R}{\mathbb{R}}
\graphicspath{{figures/}}

\title{Nurses trust triage software more\\ when it shows its reasons}
\author{Marit Visser\thanks{Corresponding author.} \and Aylin Kaya}

\begin{document}
\maketitle

\section{Introduction}
Emergency departments use triage software~\cite{lee2004}. % a note to self
Nurses overrule it in 31\% of cases.

\input{sections/results}

\bibliographystyle{plainnat}
\bibliography{references}
\end{document}
`;

const RESULTS = String.raw`\section{Results}
Agreement rose from 61\% to 78\%.

\begin{figure}[t]
  \centering
  \includegraphics[width=.8\linewidth]{agreement}
  \caption{Agreement with the advice.}
  \label{fig:agreement}
\end{figure}

\begin{table}
  \caption{Who took part.}
  \begin{tabular}{lr}
    \toprule
    Group & n \\
    \midrule
    Junior & 22 \\
    \bottomrule
  \end{tabular}
\end{table}
`;

const files = ["main.tex", "sections/results.tex"];
const read = (path: string) =>
  Promise.resolve(
    path === "main.tex" ? MAIN : path === "sections/results.tex" ? RESULTS : null,
  );

async function paper() {
  return readPaper(await expandPaper("main.tex", read, files));
}

const TALK: TalkOptions = {
  kind: "talk",
  minutes: 10,
  audience: "specialists",
  notes: true,
  questions: true,
  use: ["F1", "T1"],
};

const POSTER: PosterOptions = {
  kind: "poster",
  size: "a0",
  landscape: false,
  columns: 3,
  color: "plum",
  qr: "https://doi.org/10.1234/abcd",
  use: ["F1", "T1"],
};

describe("readPaper", () => {
  it("reads the paper with its inputs, figures and tables", async () => {
    const p = await paper();
    expect(p.title).toBe(
      "Nurses trust triage software more, when it shows its reasons",
    );
    expect(p.authors).toBe("Marit Visser, Aylin Kaya");
    expect(p.sections).toEqual(["Introduction", "Results"]);
    expect(p.figures).toEqual([
      {
        id: "F1",
        label: "Figure 1",
        caption: "Agreement with the advice.",
        images: ["agreement"],
        section: "Results",
      },
    ]);
    expect(p.tables[0].id).toBe("T1");
    expect(p.tables[0].tabular).toMatch(
      /^\\begin\{tabular\}\{lr\}[\s\S]*\\end\{tabular\}$/,
    );
    expect(p.bibliography).toEqual({
      kind: "bibtex",
      style: "plainnat",
      files: "references",
    });
    expect(p.preamble).toEqual([
      "\\usepackage{amsmath}",
      "\\usepackage{booktabs}",
      "\\newcommand{\\R}{\\mathbb{R}}",
      "\\graphicspath{{figures/}}",
    ]);
    expect(p.text).toContain("[F1: Agreement with the advice.]");
    expect(p.text).toContain("[T1: Who took part.]");
    expect(p.text).not.toContain("a note to self");
    expect(p.text).toContain("31\\%");
  });

  it("reads biblatex", () => {
    const p = readPaper(
      "\\usepackage[style=apa]{biblatex}\n\\addbibresource{refs.bib}\n\\begin{document}\\end{document}",
    );
    expect(p.bibliography).toEqual({
      kind: "biblatex",
      load: "\\usepackage[style=apa]{biblatex}",
      resources: ["\\addbibresource{refs.bib}"],
    });
  });

  it("keeps escaped percent signs out of comments", () => {
    expect(withoutComments("31\\% yes % no")).toBe("31\\% yes     ");
  });
});

describe("jsonIn", () => {
  it("reads JSON with LaTeX written as JSON", () => {
    expect(jsonIn('Here: {"a": "\\\\cite{x}"}')).toEqual({ a: "\\cite{x}" });
  });

  it("reads LaTeX written with single backslashes", () => {
    expect(
      jsonIn('{"a": "\\textbf{61\\%} \\cite{x} \\ref{t} \\nu", "b": "one\\nTwo"}'),
    ).toEqual({
      a: "\\textbf{61\\%} \\cite{x} \\ref{t} \\nu",
      b: "one\nTwo",
    });
  });

  it("is null without JSON", () => {
    expect(jsonIn("Sorry.")).toBeNull();
  });
});

describe("drafts", () => {
  it("asks with the paper's sections and the pieces to use", async () => {
    const [system, user] = draftMessages(await paper(), TALK);
    expect(system.content).toContain("About 8 slides");
    expect(user.content).toContain("- Results");
    expect(user.content).toContain("F1: Figure 1, Agreement with the advice.");
  });

  it("writes a Beamer talk with its marks", async () => {
    const answer = JSON.stringify({
      slides: [
        { layout: "title", heading: "Reasons build trust", points: [] },
        {
          layout: "content",
          heading: "Why",
          points: ["Nurses overrule 31% of advice"],
          from: "introduction",
          notes: "Say it.",
        },
        {
          layout: "big",
          heading: "78\\%",
          points: ["agreement with reasons"],
          figure: null,
          from: "Results",
        },
        {
          layout: "content",
          heading: "Who",
          points: [],
          figure: "F1",
          table: "T1",
          from: "Results",
        },
        { layout: "title", heading: "Questions?", points: [] },
      ],
    });
    const result = talkFile(answer, await paper(), "main.tex", TALK)!;
    expect(result.slides).toBe(6);
    const file = result.file;
    expect(draftOf(file)).toBe("main.tex");
    expect(file.split("\n")[1]).toBe("\\documentclass{beamer}");
    expect(file).toContain("\\title{Reasons build trust}");
    expect(file).toContain("\\item Nurses overrule 31\\% of advice");
    expect(file).toContain("\\note{Say it.}");
    expect(file).toContain(
      "\\includegraphics[width=\\linewidth,height=0.75\\textheight,keepaspectratio]{agreement}",
    );
    expect(fromLines(file)).toEqual(["Introduction", "Results", "Results"]);
    expect(file.indexOf("{References}")).toBeLessThan(file.indexOf("Questions?"));
    const kept = keepDraft(file);
    expect(draftOf(kept)).toBeNull();
    expect(fromLines(kept)).toEqual([]);
    expect(kept.startsWith("\\documentclass{beamer}")).toBe(true);
  });

  it("writes a tikzposter poster in columns", async () => {
    const answer = JSON.stringify({
      title: "Reasons build trust",
      sections: [
        {
          heading: "Background",
          body: "Triage software \\cite{lee2004}.",
          from: "Introduction",
        },
        {
          heading: "Results",
          body: "From 61\\% to 78\\%.",
          figure: "F1",
          from: "Results",
        },
        { heading: "What it means", body: "Show the reasons.", from: "" },
      ],
    });
    const result = posterFile(answer, await paper(), "main.tex", POSTER)!;
    expect(result.sections).toBe(4);
    const file = result.file;
    expect(file).toContain(
      "\\documentclass[25pt, a0paper, portrait, margin=0mm, innermargin=25mm, blockverticalspace=15mm, colspace=20mm]{tikzposter}",
    );
    expect(file).toContain("\\usepackage{scholarkit-poster}");
    expect(file).toContain("\\posterqr{https://doi.org/10.1234/abcd}");
    expect(file.match(/\\column\{0\.333\}/g)).toHaveLength(3);
    expect(file).toContain("\\bibliography{references}");
    expect(fromLines(file)).toEqual(["Introduction", "Results"]);
  });

  it("is null when the answer has nothing to use", async () => {
    expect(talkFile("{}", await paper(), "main.tex", TALK)).toBeNull();
    expect(
      posterFile('{"sections": []}', await paper(), "main.tex", POSTER),
    ).toBeNull();
  });

  it("names the draft next to the paper", () => {
    expect(draftPath("paper/main.tex", "talk", [])).toBe("paper/talk.tex");
    expect(draftPath("main.tex", "poster", ["poster.tex"])).toBe("poster-2.tex");
  });

  it("splits blocks into columns", () => {
    expect(intoColumns(["a", "b", "c", "d"], 2).map((c) => c.length)).toEqual([2, 2]);
    expect(intoColumns(["a"], 3)).toEqual([["a"], [], []]);
  });

  it("escapes what LaTeX would misread", () => {
    expect(tex("50% & #1, 31\\%")).toBe("50\\% \\& \\#1, 31\\%");
  });

  it("finds numbers the paper doesn't have", () => {
    const draft =
      "\\begin{document}\\column{0.333}\\block{X}{From 61\\% to 79\\%, 3 groups, \\includegraphics[width=0.9\\linewidth]{f2024}}";
    expect(numbersNotIn(draft, MAIN + RESULTS)).toEqual(["79"]);
  });
});

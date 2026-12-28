import { describe, expect, it } from "vitest";
import {
  CHART,
  codeFigure,
  diagramFigure,
  diagramOf,
  diagramPdf,
  freeDiagramPath,
  isChartPath,
  isMoleculePath,
  isPlotPath,
  MOLECULE,
  PLOT,
  chartOfTest,
  testFile,
  testInput,
  withoutDrawings,
} from "./diagrams";

const files = [
  "main.tex",
  "figures/study-flow.figure.svg",
  "figures/study-flow.pdf",
  "figures/chart.pdf",
];

describe("a diagram and its PDF", () => {
  it("lie side by side under one name", () => {
    expect(diagramPdf("figures/study-flow.figure.svg")).toBe("figures/study-flow.pdf");
  });

  it("are found from the path LaTeX includes, with or without the extension", () => {
    const diagram = "figures/study-flow.figure.svg";
    expect(diagramOf("figures/study-flow", files)).toBe(diagram);
    expect(diagramOf(" figures/study-flow.pdf ", files)).toBe(diagram);
    expect(diagramOf(diagram, files)).toBe(diagram);
  });

  it("are not made up for another PDF", () => {
    expect(diagramOf("figures/chart.pdf", files)).toBeNull();
    expect(diagramOf("figures/study", files)).toBeNull();
  });

  it("show once among the assets, and a drawing without a PDF still shows", () => {
    expect(withoutDrawings(files)).toEqual([
      "main.tex",
      "figures/study-flow.pdf",
      "figures/chart.pdf",
    ]);
    expect(withoutDrawings(["figures/new.figure.svg"])).toEqual([
      "figures/new.figure.svg",
    ]);
  });
});

describe("freeDiagramPath", () => {
  it("makes a name LaTeX takes as it is", () => {
    expect(freeDiagramPath("Étude 1: flow & design_v2", [])).toBe(
      "figures/etude-1-flow-design-v2.figure.svg",
    );
    expect(freeDiagramPath("研究", [])).toBe("figures/diagram.figure.svg");
  });

  it("never lands on a file that is there, a chart's PDF included", () => {
    expect(freeDiagramPath("Study flow", files)).toBe(
      "figures/study-flow-2.figure.svg",
    );
    expect(freeDiagramPath("Chart", files)).toBe("figures/chart-2.figure.svg");
  });
});

describe("plots", () => {
  const kept = ["figures/plot.formula.svg", "figures/plot.pdf"];

  it("knows a plot by its PDF, as a diagram", () => {
    expect(diagramOf("figures/plot", kept)).toBe("figures/plot.formula.svg");
    expect(isPlotPath("figures/plot.formula.svg")).toBe(true);
    expect(isPlotPath("figures/study-flow.figure.svg")).toBe(false);
  });

  it("gives a new one its own name", () => {
    expect(freeDiagramPath("Plot", [], PLOT)).toBe("figures/plot.formula.svg");
    expect(freeDiagramPath("Plot", kept, PLOT)).toBe("figures/plot-2.formula.svg");
    expect(freeDiagramPath("Plot", kept)).toBe("figures/plot-2.figure.svg");
  });
});

describe("diagramFigure", () => {
  const path = "figures/study-flow.figure.svg";

  it("includes the PDF, with the name as the caption", () => {
    const figure = diagramFigure(path, "Costs & 50% off", 200);
    expect(figure).toContain("\\includegraphics{figures/study-flow}");
    expect(figure).toContain("\\caption{Costs \\& 50\\% off}");
    expect(figure).toContain("\\label{fig:study-flow}");
  });

  it("keeps a wide diagram within the text", () => {
    expect(diagramFigure(path, "Study flow", 900)).toContain(
      "\\includegraphics[width=\\linewidth]{figures/study-flow}",
    );
  });
});

describe("a chart", () => {
  it("lies beside its PDF as a diagram does", () => {
    const path = freeDiagramPath("Body mass", ["figures/body-mass.pdf"], CHART);
    expect(path).toBe("figures/body-mass-2.chart.svg");
    expect(diagramOf("figures/body-mass-2", [path])).toBe(path);
    expect(isPlotPath(path)).toBe(false);
  });

  it("goes in as code too, with a caption and a label", () => {
    expect(
      codeFigure(
        "\\begin{tikzpicture}\n  a\n\\end{tikzpicture}",
        "figures/mass.chart.svg",
        "Mass & height",
      ),
    ).toBe(
      [
        "\\begin{figure}[htbp]",
        "  \\centering",
        "  \\begin{tikzpicture}",
        "    a",
        "  \\end{tikzpicture}",
        "  \\caption{Mass \\& height}",
        "  \\label{fig:mass}",
        "\\end{figure}",
      ].join("\n"),
    );
  });
});

describe("the test of a chart", () => {
  const chart = "figures/mass.chart.svg";
  it("is a file beside the chart that leads back to it", () => {
    expect(testInput(chart)).toBe("\\input{figures/mass.test}");
    expect(testFile(chart, "Mass was higher.")).toMatch(/^% .+\nMass was higher\.\n$/);
    expect(chartOfTest("figures/mass.test", ["a.pdf", chart])).toBe(chart);
    expect(chartOfTest("figures/mass.test.tex", [chart])).toBe(chart);
    expect(chartOfTest("chapters/intro", [chart])).toBeNull();
    expect(chartOfTest("figures/other.test", [chart])).toBeNull();
  });
});

describe("a molecule", () => {
  it("lies beside its PDF as a diagram does", () => {
    const path = freeDiagramPath("(S)-Ibuprofen", [], MOLECULE);
    expect(path).toBe("figures/s-ibuprofen.molecule.svg");
    expect(diagramOf("figures/s-ibuprofen.pdf", [path])).toBe(path);
    expect(isMoleculePath(path)).toBe(true);
    expect(isChartPath(path)).toBe(false);
  });
});

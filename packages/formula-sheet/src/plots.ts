import {
  hasHead,
  head,
  isRelation,
  names,
  parts,
  plotBlock,
  sidesOf,
  writeTex,
  type Answer,
  type Line,
  type MathBlock,
  type PlotBlock,
  type Tree,
} from "@scholarkit/formula";

const drawable = (tree: Tree): boolean =>
  !isRelation(tree) &&
  !hasHead(
    tree,
    "Matrix",
    "List",
    "And",
    "Or",
    "Integrate",
    "D",
    "Limit",
    "ImaginaryUnit",
  );

/** The plot that goes with a line, or null when there is nothing to draw. */
export function plotFor(
  block: MathBlock,
  line: Line,
  answer: Answer | null,
): PlotBlock | null {
  if (line.kind === "defines")
    return line.takes.length === 1 && drawable(line.tree)
      ? plotBlock([block.tex], null)
      : null;
  if (line.kind !== "task") return null;
  const { tree, task } = line;
  if (answer?.kind === "function") return plotBlock([writeTex(answer.tree)]);
  if (head(tree) === "List" || names(tree).length === 0) return null;
  if (isRelation(tree)) {
    if (!parts(tree).every(drawable) || parts(tree).length !== 2) return null;
    const about = task.do === "solve" || task.do === "inequality" ? task.name : null;
    if (about && !names(tree).includes(about)) return null;
    // As they were written, so that the plot follows the lines above.
    const sides = head(tree) === "Equal" ? sidesOf(block.tex) : null;
    const curves = sides ?? parts(tree).map((side) => writeTex(side));
    // The axis is there already.
    return plotBlock(parts(tree)[1] === 0 ? curves.slice(0, 1) : curves, block.id);
  }
  if (drawable(tree)) return plotBlock([block.tex]);
  return answer?.kind === "value" && drawable(answer.tree) && names(answer.tree).length
    ? plotBlock([writeTex(answer.tree)])
    : null;
}

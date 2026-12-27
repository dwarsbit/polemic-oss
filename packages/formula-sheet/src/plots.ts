import {
  evaluate,
  hasHead,
  head,
  isRelation,
  names,
  parts,
  plotBlock,
  sidesOf,
  worthOf,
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
    worthOf(tree),
    "Matrix",
    "List",
    "And",
    "Or",
    "Integrate",
    "D",
    "Limit",
    "ImaginaryUnit",
    "Point",
  );

/** Both names of the plane, so that its picture is a curve there. */
const isInPlane = (tree: Tree): boolean =>
  ["x", "y"].every((name) => names(tree).includes(name));

/** What an integral with numbers for bounds is the area under. */
function areaIn(tree: Tree): { of: Tree; from: number; till: number } | null {
  if (head(tree) !== "Integrate") return null;
  const [of, over] = parts(tree);
  if (head(over) !== "Tuple" || !drawable(of)) return null;
  const [name, ...bounds] = parts(over);
  const [from, till] = bounds.map((one) => evaluate(one)).sort((a, b) => a - b);
  // Without a name in it, or with another one, nothing says which way it runs.
  if (names(of).join() !== name || !Number.isFinite(from) || !Number.isFinite(till))
    return null;
  return from < till ? { of, from, till } : null;
}

/** The plot that goes with a line, or null when there is nothing to draw. */
export function plotFor(
  block: MathBlock,
  line: Line,
  answer: Answer | null,
): PlotBlock | null {
  if (line.kind === "defines")
    // T(t) = 20 + 5t, and y = 2x too.
    return (line.takes.length || names(line.tree).length) === 1 && drawable(line.tree)
      ? plotBlock([block.tex], null)
      : null;
  if (line.kind === "drawn") return plotBlock([block.tex]);
  if (line.kind !== "task") return null;
  const { tree, task } = line;
  const area = areaIn(tree);
  if (area)
    return {
      ...plotBlock([writeTex(area.of)], block.id),
      extras: [{ range: null, shade: { to: null, from: area.from, till: area.till } }],
    };
  if (answer?.kind === "function") return plotBlock([writeTex(answer.tree)]);
  if (head(tree) === "List" || names(tree).length === 0) return null;
  if (isRelation(tree)) {
    if (!parts(tree).every(drawable) || parts(tree).length !== 2) return null;
    if (head(tree) === "Equal" && isInPlane(tree)) return plotBlock([block.tex]);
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

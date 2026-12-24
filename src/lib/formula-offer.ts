import { StateEffect, StateField, type Extension } from "@codemirror/state";
import { ViewPlugin, type EditorView, type ViewUpdate } from "@codemirror/view";
import { hasFormula } from "@/lib/formula";
import { mathAction } from "@/lib/math-hover";
import {
  findMathRegion,
  mathRegionsBefore,
  stripMathAnnotations,
  type MathRegion,
} from "@/lib/math-region";
import { useFormulaStore } from "@/store/formula";

/** The equation the card is or was open for, kept in its place while the text changes. */
const setEquation = StateEffect.define<{ from: number; to: number }>();
const equationField = StateField.define<{ from: number; to: number } | null>({
  create: () => null,
  update(value, tr) {
    for (const effect of tr.effects) if (effect.is(setEquation)) return effect.value;
    return (
      value && {
        from: tr.changes.mapPos(value.from, 1),
        to: tr.changes.mapPos(value.to, -1),
      }
    );
  },
});

/** Math with something to work out, not a name such as $t$. */
const WORK =
  /[=<>+\-*/^]|\\(?:frac|dfrac|tfrac|sqrt|int|sum|lim|sin|cos|tan|ln|log|exp|le|ge|leq|geq|cdot|times|begin)\b/;

/** The equation at `pos` that Formula can be asked about, or null. */
export function equationAt(view: EditorView, pos: number): MathRegion | null {
  if (!hasFormula || view.state.readOnly) return null;
  const region = findMathRegion(view.state.doc.toString(), pos);
  return region && WORK.test(region.source) ? region : null;
}

/** The lines of an environment such as align, without the marks that set them under each other. */
function rows(body: string): string[] {
  const found = [""];
  let depth = 0;
  for (const [part] of body.matchAll(/\\\\(?:\[[^\]]*\])?|\\[a-zA-Z]+|\\.|[^\\]/gs)) {
    if (part === "\\begin" || part === "{") depth++;
    if (part === "\\end" || part === "}") depth--;
    if (depth === 0 && part.startsWith("\\\\")) found.push("");
    else if (depth > 0 || part !== "&") found[found.length - 1] += part;
  }
  return found.map((row) => row.trim()).filter(Boolean);
}

/** An equation as Formula reads it: one line, or a system. */
export function equationTex({ source, environment }: MathRegion): string {
  const tex = stripMathAnnotations(source)
    .replace(/(?<!\\)((?:\\\\)*)%.*$/gm, "$1")
    .trim();
  if (!environment || environment === "cases") return wrapped(tex, environment);
  const lines = rows(tex);
  // A line that starts with its sign goes on with the line above it.
  return lines.length < 2 || lines.some((line) => /^(?:[=<>+-]|\\[lg]eq?\b)/.test(line))
    ? lines.join(" ")
    : wrapped(lines.join(" \\\\ "), "cases");
}
const wrapped = (tex: string, environment: string | null): string =>
  environment ? `\\begin{${environment}}${tex}\\end{${environment}}` : tex;

/** An answer in the environment of the equation it belongs to, where that numbers one line. */
export const displayLike = (region: MathRegion, latex: string): string =>
  region.environment === "equation"
    ? `\\begin{equation}\n  ${latex}\n\\end{equation}`
    : `\\[\n  ${latex}\n\\]`;

/** Puts lines under the line where the equation ends. */
function insertUnder(view: EditorView, latex: string) {
  const at = view.state.field(equationField)?.to;
  if (at === undefined) return;
  const { to } = view.state.doc.lineAt(at);
  view.dispatch({
    changes: { from: to, insert: `\n${latex}` },
    selection: { anchor: to + 1 + latex.length },
    userEvent: "input",
    scrollIntoView: true,
  });
  view.focus();
}

function show(view: EditorView, region: MathRegion) {
  useFormulaStore.getState().show({
    tex: equationTex(region),
    above: mathRegionsBefore(view.state.doc.toString(), region.from).map(equationTex),
    place: () => {
      const now = view.state.field(equationField, false);
      const [start, end] = now
        ? [view.coordsAtPos(now.from), view.coordsAtPos(now.to)]
        : [];
      const box = view.scrollDOM.getBoundingClientRect();
      if (!start || !end || end.bottom < box.top || start.top > box.bottom) return null;
      const left = Math.min(start.left, view.coordsAtPos(now!.to)!.left);
      return { left, top: start.top, bottom: end.bottom };
    },
    insert: (latex) => insertUnder(view, latex),
    focus: () => view.focus(),
    display: (latex) => displayLike(region, latex),
  });
}

/** Opens Formula's card for the equation at `pos`. */
export function openEquation(view: EditorView, pos: number): void {
  const region = equationAt(view, pos);
  if (!region) return;
  view.dispatch({ effects: setEquation.of({ from: region.from, to: region.to }) });
  show(view, region);
}

/** The card follows what is typed in its equation. */
const follow = ViewPlugin.fromClass(
  class {
    destroyed = false;
    constructor(readonly view: EditorView) {}
    update(update: ViewUpdate) {
      if (!update.docChanged || !useFormulaStore.getState().equation) return;
      queueMicrotask(() => {
        if (this.destroyed || !useFormulaStore.getState().equation) return;
        const at = this.view.state.field(equationField);
        const region = at && equationAt(this.view, at.from);
        if (region) show(this.view, region);
        else useFormulaStore.getState().show(null);
      });
    }
    destroy() {
      this.destroyed = true;
      useFormulaStore.getState().show(null);
    }
  },
);

/** Formula's button in the preview over an equation, and its card. */
export const formulaOffer: Extension = hasFormula
  ? [equationField, follow, mathAction.of({ at: equationAt, run: openEquation })]
  : [];

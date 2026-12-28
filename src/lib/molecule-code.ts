import { StateField, type EditorState, type Extension } from "@codemirror/state";
import {
  Decoration,
  EditorView,
  WidgetType,
  type DecorationSet,
} from "@codemirror/view";
import { withMoleculeCode } from "@scholarkit/molecule-editor/host";
import { t } from "@scholarkit/i18n";
import { ensurePackages } from "@/lib/editor-figure";
import { hasMolecule, moleculesIn } from "@/lib/molecule";
import { editMolecule } from "@/store/diagrams";

/**
 * The drawings of molecules in LaTeX code. Each holds itself in a comment, a long line with nothing
 * to read: the editor shows a button for changing the drawing there.
 */

/** Opens the drawing in `code`, and puts what comes back in its place. */
function open(view: EditorView, code: string) {
  editMolecule(code, (next) => {
    // The text may have changed meanwhile, by someone else too.
    const change = withMoleculeCode(view.state.doc.toString(), code, next);
    if (!change) return false;
    view.dispatch({ changes: change, userEvent: "input.molecule" });
    ensurePackages(["chemfig"]);
    view.focus();
    return true;
  });
}

class KeptWidget extends WidgetType {
  constructor(
    private readonly code: string,
    private readonly name: string,
    private readonly editable: boolean,
  ) {
    super();
  }

  override eq(other: KeptWidget) {
    return this.code === other.code && this.editable === other.editable;
  }

  override toDOM(view: EditorView) {
    if (!this.editable) {
      const mark = document.createElement("span");
      mark.className = "cm-molecule-kept";
      mark.textContent = "% …";
      return mark;
    }
    const button = document.createElement("button");
    button.type = "button";
    button.className = "cm-molecule-edit";
    button.textContent = t("Edit molecule");
    if (this.name)
      button.setAttribute("aria-label", `${t("Edit molecule")}: ${this.name}`);
    button.addEventListener("mousedown", (event) => event.preventDefault());
    button.addEventListener("click", () => open(view, this.code));
    return button;
  }

  override ignoreEvent() {
    return true;
  }
}

function marksOf(state: EditorState): DecorationSet {
  const text = state.doc.toString();
  return Decoration.set(
    moleculesIn(text).map(({ from, to, kept, name }) =>
      Decoration.replace({
        widget: new KeptWidget(text.slice(from, to), name, !state.readOnly),
      }).range(kept.from, kept.to),
    ),
  );
}

const field = StateField.define<DecorationSet>({
  create: marksOf,
  update: (marks, { docChanged, state }) => (docChanged ? marksOf(state) : marks),
  provide: (own) => [
    EditorView.decorations.from(own),
    // The cursor goes over it, and Backspace takes it away whole.
    EditorView.atomicRanges.of((view) => view.state.field(own)),
  ],
});

export const moleculeCode: Extension = hasMolecule ? field : [];

/** Opens the drawing whose code is around `pos`; null when there is none. */
export function moleculeAt(view: EditorView, pos: number): (() => void) | null {
  if (view.state.readOnly) return null;
  const text = view.state.doc.toString();
  const at = moleculesIn(text).find(({ from, to }) => from <= pos && pos <= to);
  return at ? () => open(view, text.slice(at.from, at.to)) : null;
}

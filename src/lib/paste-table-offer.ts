import { StateEffect, StateField, type Extension } from "@codemirror/state";
import { EditorView, keymap, showTooltip, type Tooltip } from "@codemirror/view";
import { t, tn } from "@scholarkit/i18n";
import { ensurePackages } from "@/lib/editor-figure";
import { pastedCells, tableFromCells } from "@/lib/table-paste";

/**
 * The Code face's spreadsheet paste: cells go in as the plain text they
 * are, and a card under them offers to make them a LaTeX table. The
 * card goes with the next edit, a click elsewhere or Escape.
 */

interface Offer {
  from: number;
  to: number;
  cells: string[][];
}

const setOffer = StateEffect.define<Offer | null>();

const offerField = StateField.define<Offer | null>({
  create: () => null,
  update(value, tr) {
    for (const effect of tr.effects) if (effect.is(setOffer)) return effect.value;
    if (value === null) return null;
    if (tr.docChanged) return null;
    // The cursor left the pasted text.
    const head = tr.state.selection.main.head;
    if (tr.selection && (head < value.from || head > value.to)) return null;
    return value;
  },
  provide: (field) =>
    showTooltip.compute([field], (state): Tooltip | null => {
      const offer = state.field(field);
      if (offer === null) return null;
      return {
        pos: offer.to,
        above: false,
        create: (view) => ({ dom: offerCard(view, offer) }),
      };
    }),
});

function offerCard(view: EditorView, offer: Offer): HTMLElement {
  const dom = document.createElement("div");
  dom.className = "paste-table-offer";
  dom.setAttribute("role", "status");
  const text = document.createElement("span");
  text.textContent = t("Pasted {rows} and {columns} from a spreadsheet", {
    rows: tn(offer.cells.length, "{count} row", "{count} rows"),
    columns: tn(offer.cells[0]?.length ?? 0, "{count} column", "{count} columns"),
  });
  const button = document.createElement("button");
  button.type = "button";
  button.className = "paste-table-offer-action";
  button.textContent = t("Insert as a table");
  // Keep the editor's focus and selection on click.
  button.addEventListener("mousedown", (event) => event.preventDefault());
  button.addEventListener("click", () => insertAsTable(view));
  dom.append(text, button);
  return dom;
}

/** Swap the pasted text for a table float. */
function insertAsTable(view: EditorView): boolean {
  const offer = view.state.field(offerField, false) ?? null;
  if (offer === null) return false;
  const latex = tableFromCells(offer.cells);
  view.dispatch({
    changes: { from: offer.from, to: offer.to, insert: latex },
    selection: { anchor: offer.from + latex.length },
    effects: setOffer.of(null),
    userEvent: "input.paste",
    scrollIntoView: true,
  });
  ensurePackages(["booktabs"]);
  view.focus();
  return true;
}

/** Paste the clipboard as text, and offer a table when it holds cells. */
function onPaste(event: ClipboardEvent, view: EditorView): boolean {
  if (view.state.readOnly) return false;
  const data = event.clipboardData;
  if (data === null) return false;
  const text = data.getData("text/plain");
  const cells = pastedCells({ html: data.getData("text/html"), text });
  if (cells === null || text.length === 0) return false;
  event.preventDefault();
  const range = view.state.selection.main;
  const insert = view.state.toText(text);
  view.dispatch({
    changes: { from: range.from, to: range.to, insert },
    selection: { anchor: range.from + insert.length },
    effects: setOffer.of({ from: range.from, to: range.from + insert.length, cells }),
    userEvent: "input.paste",
    scrollIntoView: true,
  });
  return true;
}

export const pasteTableOffer: Extension = [
  offerField,
  EditorView.domEventHandlers({ paste: onPaste }),
  keymap.of([
    {
      key: "Escape",
      run: (view) => {
        if (view.state.field(offerField, false) == null) return false;
        view.dispatch({ effects: setOffer.of(null) });
        return true;
      },
    },
  ]),
];

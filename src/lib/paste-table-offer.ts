import { StateEffect, StateField, type Extension } from "@codemirror/state";
import { EditorView, keymap, showTooltip, type Tooltip } from "@codemirror/view";
import { t, tn } from "@scholarkit/i18n";
import { ensurePackages } from "@/lib/editor-figure";
import { projectSetup } from "@/lib/project-texts";
import { pastedTable, type ClipboardText } from "@/lib/table-paste";

/**
 * The Code face's paste of a table: it goes in as the plain text it is,
 * and a card under it offers to make it a LaTeX table. The
 * card goes with the next edit, a click elsewhere or Escape.
 */

interface Offer {
  from: number;
  to: number;
  clipboard: ClipboardText;
  rows: number;
  columns: number;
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
  text.textContent = t("Pasted {rows} and {columns}", {
    rows: tn(offer.rows, "{count} row", "{count} rows"),
    columns: tn(offer.columns, "{count} column", "{count} columns"),
  });
  const button = document.createElement("button");
  button.type = "button";
  button.className = "paste-table-offer-action";
  button.textContent = t("Insert as a table");
  // Keep the editor's focus and selection on click.
  button.addEventListener("mousedown", (event) => event.preventDefault());
  button.addEventListener("click", () => void insertAsTable(view));
  dom.append(text, button);
  return dom;
}

/** Swap the pasted text for a table float. */
async function insertAsTable(view: EditorView) {
  const offer = view.state.field(offerField, false) ?? null;
  if (offer === null) return;
  const table = pastedTable(offer.clipboard, (await projectSetup()).twoColumns);
  // The text changed while the main file was read.
  if (table === null || view.state.field(offerField, false) !== offer) return;
  const { latex, packages } = table;
  view.dispatch({
    changes: { from: offer.from, to: offer.to, insert: latex },
    selection: { anchor: offer.from + latex.length },
    effects: setOffer.of(null),
    userEvent: "input.paste",
    scrollIntoView: true,
  });
  ensurePackages(packages);
  view.focus();
}

/** Paste the clipboard as text, and offer a table when it holds cells. */
function onPaste(event: ClipboardEvent, view: EditorView): boolean {
  if (view.state.readOnly) return false;
  const data = event.clipboardData;
  if (data === null) return false;
  const text = data.getData("text/plain");
  const clipboard = { html: data.getData("text/html"), text };
  const table = text === "" ? null : pastedTable(clipboard, false);
  if (table === null) return false;
  event.preventDefault();
  const range = view.state.selection.main;
  const insert = view.state.toText(text);
  view.dispatch({
    changes: { from: range.from, to: range.to, insert },
    selection: { anchor: range.from + insert.length },
    effects: setOffer.of({
      from: range.from,
      to: range.from + insert.length,
      clipboard,
      rows: table.rows,
      columns: table.columns,
    }),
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

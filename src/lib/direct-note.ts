/**
 * The note next to an edit that suggest mode did not record: the
 * preamble changes directly. It sits after the edited line, or below
 * it when there is no room, and goes away by itself.
 */

import { t } from "@scholarkit/i18n";

/** How long the note stays after the last edit, in milliseconds. */
const SHOWN_FOR = 5000;
const GAP = 14;
const MARGIN = 8;

/** Lucide "file-pen", the sign on the Suggest switch. */
const ICON =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12.659 22H18a2 2 0 0 0 2-2V8a2.4 2.4 0 0 0-.706-1.706l-3.588-3.588A2.4 2.4 0 0 0 14 2H6a2 2 0 0 0-2 2v9.34"/><path d="M14 2v5a1 1 0 0 0 1 1h5"/><path d="M10.378 12.622a1 1 0 0 1 3 3.003L8.36 20.637a2 2 0 0 1-.854.506l-2.867.837a.5.5 0 0 1-.62-.62l.836-2.869a2 2 0 0 1 .506-.853z"/></svg>';

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

let note: HTMLElement | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

/** Takes the note away. */
export function hideDirectNote() {
  clearTimeout(timer);
  window.removeEventListener("scroll", hideDirectNote, true);
  window.removeEventListener("resize", hideDirectNote);
  note?.remove();
  note = null;
}

/** Shows the note after `line` (the end of the edited line, in the
 *  window), inside `editor`. */
export function showDirectNote(line: Box, editor: Box) {
  clearTimeout(timer);
  timer = setTimeout(hideDirectNote, SHOWN_FOR);
  if (note === null) {
    note = document.createElement("div");
    note.className = "suggest-direct-note";
    note.setAttribute("role", "status");
    note.innerHTML = ICON;
    const text = document.createElement("span");
    const lead = document.createElement("strong");
    lead.textContent = t("Not a suggestion.");
    text.append(lead, " ", t("The preamble changes directly."));
    note.append(text);
    document.body.append(note);
    // It points at a line: gone once the text moves under it.
    window.addEventListener("scroll", hideDirectNote, true);
    window.addEventListener("resize", hideDirectNote);
  }
  const { width, height } = note.getBoundingClientRect();
  const beside = line.right + GAP + width <= editor.right - MARGIN;
  const left = beside
    ? line.right + GAP
    : Math.max(editor.left + MARGIN, editor.right - MARGIN - width);
  const top = beside ? (line.top + line.bottom - height) / 2 : line.bottom + 4;
  note.style.left = `${left}px`;
  note.style.top = `${top}px`;
}

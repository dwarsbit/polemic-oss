// Keeps a sheet inside the files made from it, so that Formula can open them again.

import { pack, unpack } from "@scholarkit/plots";
import type { Sheet } from "./model.js";
import { readSheet } from "./open.js";

const NAME = "formula-sheet";

/** A sheet as one line of plain text, to go along in a file. `sheetIn` reads it. */
export const keptOf = (sheet: Sheet): string => pack(NAME, sheet);

/** The sheet in a file we made, or null: a picture, a PDF or LaTeX code. */
export const sheetIn = (file: string | Uint8Array): Sheet | null =>
  readSheet(unpack(NAME, file));
